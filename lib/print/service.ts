import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { orderItems, orders, payments, printJobs, type Order } from '@/db/schema';
import { env } from '@/lib/env';
import { heldByOrder } from '@/lib/gift-cards/ledger';
import { printProvider, type PrintCall, type PrintOrderInput } from '@/lib/integrations/print';
import { mapGelatoStatus, quoteMethods } from '@/lib/integrations/print/gelato-body';
import { productKey, productUid } from '@/lib/integrations/print/products';
import { storage } from '@/lib/integrations/storage';
import { sendInternalPrinterError } from '@/lib/orders/notifications';
import { logEvent } from '@/lib/orders/service';
import { canTransition, isPaidStatus, type Actor, type OrderStatus } from '@/lib/orders/status';
import { transition } from '@/lib/orders/transition';
import { renderPosterPdf } from './pdf';
import { orientationOf } from '@/lib/poster/types';

/**
 * Print file + printer. Rules (CLAUDE.md):
 * - Nothing ever goes to the printer unless the order is paid: assertPrintable() runs before EVERY call.
 * - A printer error or time-out is never retried automatically: status drukker_onzeker + internal mail.
 * - A draft only becomes a real order via the confirm button in /beheer, and only with PRINT_MODE=live.
 * - Every call is logged in print_jobs (request and response, never the key).
 */

/** Long enough for the printer to fetch the file, also when Martijn confirms a draft days later. */
export const PRINT_FILE_LINK_SECONDS = 14 * 24 * 3600;

export class NotPaidError extends Error {
  constructor(number: string) {
    super(`Bestelling ${number} is niet betaald: geen drukker-aanroep.`);
    this.name = 'NotPaidError';
  }
}

export class PrintFlowError extends Error {}

/**
 * Paid = a paid-family status AND a Mollie payment with status "paid" for exactly the order total. Only when a gift card
 * covers everything (total 0) there is no Mollie payment: then the card must really hold the full price (phase 18).
 */
export async function assertPrintable(order: Order): Promise<void> {
  if (!isPaidStatus(order.status)) throw new NotPaidError(order.number);
  const db = await getDb();
  if (order.totalCents === 0) {
    const covered = order.giftCardCode && order.giftCardCents === order.subtotalCents + order.shippingCents && (await heldByOrder(db, order.id)) === order.giftCardCents;
    if (!covered) throw new NotPaidError(order.number);
    return;
  }
  const paid = await db
    .select()
    .from(payments)
    .where(and(eq(payments.orderId, order.id), eq(payments.status, 'paid'), isNotNull(payments.paidAt)));
  if (!paid.some((p) => p.amountCents === order.totalCents)) throw new NotPaidError(order.number);
}

async function load(orderId: string) {
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) throw new PrintFlowError('Bestelling niet gevonden');
  const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  if (!item) throw new PrintFlowError('Bestelling zonder poster');
  return { order, item };
}

// ---------- print file ----------

export async function generatePrintFile(orderId: string, actorLabel: string, actor: Actor = 'system'): Promise<{ key: string; bytes: number }> {
  const { order, item } = await load(orderId);
  await assertPrintable(order);
  const pdf = await renderPosterPdf(item.posterConfig, item.format, env().PRINT_BLEED_MM, `Taper ${order.number}`);
  const key = `bestellingen/${order.number}/poster-${Date.now()}.pdf`;
  await storage().put(key, pdf.bytes, 'application/pdf');
  const db = await getDb();
  await db.update(orders).set({ printFileKey: key, printFileCreatedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, orderId));
  await logEvent(db, {
    orderId,
    type: 'printbestand',
    actor: actorLabel,
    reason: 'Printbestand gemaakt',
    data: { key, bytes: pdf.bytes.length, format: item.format, bleedMm: env().PRINT_BLEED_MM, widthPt: pdf.widthPt, heightPt: pdf.heightPt },
  });
  if (order.status === 'betaald' && canTransition('betaald', 'printbestand_klaar', actor))
    await transition(orderId, 'printbestand_klaar', actor, { actorLabel, expectFrom: ['betaald'] });
  return { key, bytes: pdf.bytes.length };
}

// ---------- printer calls ----------

async function logCall(orderId: string, action: string, call: PrintCall) {
  const db = await getDb();
  const [row] = await db
    .insert(printJobs)
    .values({
      orderId,
      partner: 'gelato',
      action,
      mode: printProvider().mode,
      externalId: call.externalId,
      status: call.ok ? call.status : `fout: ${call.status}`,
      trackingUrl: call.trackingUrl,
      request: call.request as object,
      response: call.response as object,
      error: call.error,
    })
    .returning();
  return row!;
}

/** On an uncertain outcome: drukker_onzeker + internal mail. Never a retry. */
async function handleFailure(order: Order, action: string, call: PrintCall, jobId: string, actorLabel: string) {
  await logEvent(await getDb(), { orderId: order.id, type: 'drukker', actor: actorLabel, reason: `${action} mislukt: ${call.error}`, data: { jobId, uncertain: call.uncertain } });
  if (call.uncertain && canTransition(order.status, 'drukker_onzeker', 'print'))
    await transition(order.id, 'drukker_onzeker', 'print', { actorLabel, reason: `Onzeker na ${action}: ${call.error}`, expectFrom: [order.status] });
  await sendInternalPrinterError(order, `${action}: ${call.error ?? 'onbekende fout'}`, jobId);
}

async function buildInput(order: Order, item: Awaited<ReturnType<typeof load>>['item']): Promise<PrintOrderInput> {
  if (!order.printFileKey) throw new PrintFlowError('Maak eerst het printbestand.');
  const key = productKey(item.format, item.paper, item.frame, orientationOf(item.posterConfig));
  return {
    orderNumber: order.number,
    orderId: order.id,
    email: order.email,
    phone: order.phone,
    shippingAddress: order.shippingAddress,
    items: [{ itemReferenceId: item.id, productKey: key, productUid: productUid(key), fileUrl: await storage().signedUrl(order.printFileKey, PRINT_FILE_LINK_SECONDS), quantity: item.quantity }],
  };
}

/** Quote, then a DRAFT order (orderType "draft"). Never a real order. */
export async function createDraftOrder(orderId: string, actorLabel: string, actor: Actor = 'system'): Promise<{ ok: boolean; message: string }> {
  const { order, item } = await load(orderId);
  await assertPrintable(order);
  if (order.status !== 'printbestand_klaar') throw new PrintFlowError(`Een conceptorder kan alleen vanuit "printbestand klaar" (nu: ${order.status}).`);
  const provider = printProvider();
  const input = await buildInput(order, item);

  const quote = await provider.quote(input);
  const quoteJob = await logCall(orderId, 'quote', quote);
  if (!quote.ok) {
    await handleFailure(order, 'offerte', quote, quoteJob.id, actorLabel);
    return { ok: false, message: `Offerte mislukt: ${quote.error}` };
  }

  // The method the customer saw the delivery period for, as long as Gelato still offers it. Otherwise we leave it out and
  // Gelato takes the cheapest one, the same rule as cheapestMethod().
  const promised = order.deliveryEstimate?.shipmentMethodUid;
  const shipmentMethodUid = quoteMethods(quote.response).some((m) => m.uid === promised) ? promised : null;
  const draft = await provider.createDraft({ ...input, shipmentMethodUid });
  const job = await logCall(orderId, 'draft', draft);
  if (!draft.ok || !draft.externalId) {
    await handleFailure(order, 'conceptorder', { ...draft, error: draft.error ?? 'geen order-id ontvangen' }, job.id, actorLabel);
    return { ok: false, message: `Conceptorder mislukt: ${draft.error ?? 'geen order-id ontvangen'}` };
  }
  await transition(orderId, 'bij_drukker_concept', 'print', {
    actorLabel,
    reason: provider.mode === 'mock' ? 'Dry-run: conceptorder niet echt verstuurd' : `Conceptorder ${draft.externalId}`,
    data: { externalId: draft.externalId, mode: provider.mode },
    expectFrom: ['printbestand_klaar'],
  });
  void actor;
  return { ok: true, message: provider.mode === 'mock' ? 'Dry-run: het volledige verzoek staat hieronder, er is niets verstuurd.' : `Conceptorder ${draft.externalId} aangemaakt.` };
}

async function latestExternalId(orderId: string): Promise<string | null> {
  const db = await getDb();
  const [job] = await db
    .select()
    .from(printJobs)
    .where(and(eq(printJobs.orderId, orderId), eq(printJobs.action, 'draft'), isNotNull(printJobs.externalId)))
    .orderBy(desc(printJobs.createdAt))
    .limit(1);
  return job?.externalId ?? null;
}

/** Turns the draft into a real (paid) order at the printer. Only via the admin button, only with PRINT_MODE=live. */
export async function confirmDraftOrder(orderId: string, actorLabel: string): Promise<{ ok: boolean; message: string }> {
  const { order } = await load(orderId);
  await assertPrintable(order);
  const provider = printProvider();
  if (provider.mode !== 'live' || env().modes.print !== 'live') throw new PrintFlowError('Bevestigen kan alleen met PRINT_MODE=live en een Gelato-sleutel.');
  if (order.status !== 'bij_drukker_concept') throw new PrintFlowError('Er is geen conceptorder om te bevestigen.');
  const externalId = await latestExternalId(orderId);
  if (!externalId) throw new PrintFlowError('Geen order-id van de drukker gevonden.');
  const call = await provider.confirmDraft(externalId);
  const job = await logCall(orderId, 'confirm', call);
  if (!call.ok) {
    await handleFailure(order, 'bevestigen', call, job.id, actorLabel);
    return { ok: false, message: `Bevestigen mislukt: ${call.error}` };
  }
  await transition(orderId, 'in_productie', 'print', { actorLabel, reason: `Order ${externalId} bevestigd bij de drukker`, expectFrom: ['bij_drukker_concept'] });
  return { ok: true, message: 'Order bevestigd bij de drukker.' };
}

/** Fetches the status at the printer (button in /beheer, and after every webhook). */
export async function refreshPrintStatus(orderId: string, actorLabel: string): Promise<{ ok: boolean; message: string }> {
  const { order } = await load(orderId);
  await assertPrintable(order);
  const externalId = await latestExternalId(orderId);
  if (!externalId) return { ok: false, message: 'Er is nog geen order bij de drukker.' };
  const call = await printProvider().getStatus(externalId);
  const job = await logCall(orderId, 'status', call);
  if (!call.ok) {
    await logEvent(await getDb(), { orderId, type: 'drukker', actor: actorLabel, reason: `Status ophalen mislukt: ${call.error}`, data: { jobId: job.id } });
    return { ok: false, message: `Status ophalen mislukt: ${call.error}` };
  }
  return applyPrinterStatus(order, mapGelatoStatus(call.status), call.trackingUrl, actorLabel, call.status);
}

async function applyPrinterStatus(order: Order, target: OrderStatus | null, trackingUrl: string | null, actorLabel: string, raw: string) {
  const db = await getDb();
  if (trackingUrl && trackingUrl !== order.trackingUrl) {
    await db.update(orders).set({ trackingUrl, updatedAt: new Date() }).where(eq(orders.id, order.id));
    order = { ...order, trackingUrl };
  }
  if (!target || target === order.status) return { ok: true, message: `Status bij de drukker: ${raw} (geen wijziging).` };
  if (target === 'drukker_onzeker' && canTransition(order.status, 'drukker_onzeker', 'print')) {
    await transition(order.id, 'drukker_onzeker', 'print', { actorLabel, reason: `Drukker meldt: ${raw}` });
    await sendInternalPrinterError(order, `Drukker meldt status ${raw}`, `status-${raw}-${Date.now()}`);
    return { ok: true, message: `Drukker meldt ${raw}: status drukker onzeker.` };
  }
  // Walk forward step by step (e.g. bij_drukker_concept → in_productie → verzonden) so each step is in the timeline.
  const path: OrderStatus[] = ['bij_drukker_concept', 'in_productie', 'verzonden', 'geleverd'];
  const from = path.indexOf(order.status);
  const to = path.indexOf(target);
  if (from >= 0 && to > from) {
    for (const step of path.slice(from + 1, to + 1)) await transition(order.id, step, 'print', { actorLabel, reason: `Drukker: ${raw}` });
    return { ok: true, message: `Status bijgewerkt naar ${target}.` };
  }
  if (order.status === 'drukker_onzeker') return { ok: true, message: `Drukker meldt ${raw}. Los "drukker onzeker" manueel op.` };
  return { ok: true, message: `Status bij de drukker: ${raw}.` };
}

/** Gelato webhook: we only use it as a trigger and always fetch the real status ourselves. */
export async function handlePrinterWebhook(externalId: string): Promise<'onbekend' | 'verwerkt'> {
  assertWinkel();
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(externalId)) return 'onbekend';
  const db = await getDb();
  const [job] = await db.select().from(printJobs).where(eq(printJobs.externalId, externalId)).limit(1);
  if (!job) return 'onbekend';
  await refreshPrintStatus(job.orderId, 'gelato-webhook');
  return 'verwerkt';
}

/**
 * MOCK ONLY: pretend the printer reports a status, to test the whole flow (incl. the shipped mail) without Gelato.
 * Refuses to run when PRINT_MODE is not mock.
 */
export async function simulatePrinterStatus(orderId: string, raw: 'in_production' | 'shipped' | 'delivered' | 'failed', actorLabel: string) {
  if (printProvider().mode !== 'mock') throw new PrintFlowError('Simuleren kan alleen in nepmodus.');
  const { order } = await load(orderId);
  await assertPrintable(order);
  const trackingUrl = raw === 'shipped' || raw === 'delivered' ? `https://example.test/track/${order.number}` : null;
  await logCall(orderId, 'status', {
    ok: true,
    request: { simulatie: true },
    response: { simulatie: true, fulfillmentStatus: raw, trackingUrl },
    externalId: null,
    status: raw,
    trackingUrl,
    error: null,
    uncertain: false,
  });
  return applyPrinterStatus(order, mapGelatoStatus(raw), trackingUrl, `${actorLabel} (simulatie)`, raw);
}

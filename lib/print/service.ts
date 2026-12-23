import { and, asc, desc, eq, exists, inArray, isNotNull, lt, or, sql } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { orderItems, orders, payments, printJobs, type Order, type PrintJob } from '@/db/schema';
import { env } from '@/lib/env';
import { heldByOrder } from '@/lib/gift-cards/ledger';
import { asPartner, mapPrinterStatus, PARTNER_NAMES, PRINT_FILE_TYPE, printProvider, printProviderFor, printumoBlocked, shipmentMethods, type PrintCall, type PrintOrderInput, type PrintProvider } from '@/lib/integrations/print';
import type { PrintPartner } from '@/lib/env';
import { imageOrderIdOf } from '@/lib/integrations/print/printumo';
import { printumoRefusal } from '@/lib/integrations/print/printumo-body';
import { mapGelatoStatus } from '@/lib/integrations/print/gelato-body';
import { productKey, productUid } from '@/lib/integrations/print/products';
import { storage } from '@/lib/integrations/storage';
import { sendInternalPrinterError } from '@/lib/orders/notifications';
import { isBeingPlaced, logEvent, OrderBusyError, PLACING } from '@/lib/orders/service';
import { canTransition, isPaidStatus, type Actor, type OrderStatus } from '@/lib/orders/status';
import { transition } from '@/lib/orders/transition';
import { renderPosterPdf } from './pdf';
import { renderPosterPng } from './png';
import { orientationOf } from '@/lib/poster/types';

/**
 * Print file + printer. Rules (CLAUDE.md):
 * - Nothing ever goes to the printer unless the order is paid: assertPrintable() runs before EVERY call.
 * - A printer error or time-out is never retried automatically: status drukker_onzeker + internal mail.
 * - A draft only becomes a real order via the confirm button in /beheer, and only with PRINT_MODE=live.
 * - Printumo has no drafts: the order waits (wacht_op_bevestiging) and nothing is sent until that button is clicked.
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

async function renderFor(partner: PrintProvider['partner'], item: Awaited<ReturnType<typeof load>>['item'], title: string) {
  if (partner === 'printumo') {
    const { bytes, widthPx, heightPx } = await renderPosterPng(item.posterConfig, item.format, title);
    return { bytes, contentType: 'image/png', size: { bleedMm: 0, widthPx, heightPx } };
  }
  const bleedMm = env().PRINT_BLEED_MM;
  const { bytes, widthPt, heightPt } = await renderPosterPdf(item.posterConfig, item.format, bleedMm, title);
  return { bytes, contentType: 'application/pdf', size: { bleedMm, widthPt, heightPt } };
}

export async function generatePrintFile(orderId: string, actorLabel: string, actor: Actor = 'system'): Promise<{ key: string; bytes: number }> {
  const { order, item } = await load(orderId);
  await assertPrintable(order);
  const partner = printProvider().partner;
  const file = await renderFor(partner, item, `Taper ${order.number}`);
  const key = `bestellingen/${order.number}/poster-${Date.now()}.${PRINT_FILE_TYPE[partner]}`;
  await storage().put(key, file.bytes, file.contentType);
  const db = await getDb();
  await db.update(orders).set({ printFileKey: key, printFileCreatedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, orderId));
  await logEvent(db, {
    orderId,
    type: 'printbestand',
    actor: actorLabel,
    reason: 'Printbestand gemaakt',
    data: { key, bytes: file.bytes.length, format: item.format, ...file.size },
  });
  if (order.status === 'betaald' && canTransition('betaald', 'printbestand_klaar', actor))
    await transition(orderId, 'printbestand_klaar', actor, { actorLabel, expectFrom: ['betaald'] });
  return { key, bytes: file.bytes.length };
}

// ---------- printer calls ----------

async function logCall(provider: PrintProvider, orderId: string, action: string, call: PrintCall) {
  const db = await getDb();
  const [row] = await db
    .insert(printJobs)
    .values({ orderId, partner: provider.partner, action, mode: provider.mode, ...outcome(call) })
    .returning();
  return row!;
}

const outcome = (call: PrintCall) => ({
  externalId: call.externalId,
  status: call.ok ? call.status : `fout: ${call.status}`,
  trackingUrl: call.trackingUrl,
  request: call.request as object,
  response: call.response as object,
  error: call.error,
});

/** On an uncertain outcome: drukker_onzeker + internal mail. Never a retry. */
async function handleFailure(order: Order, action: string, call: PrintCall, jobId: string, actorLabel: string) {
  await logEvent(await getDb(), { orderId: order.id, type: 'drukker', actor: actorLabel, reason: `${action} mislukt: ${call.error}`, data: { jobId, uncertain: call.uncertain } });
  if (call.uncertain && canTransition(order.status, 'drukker_onzeker', 'print'))
    await transition(order.id, 'drukker_onzeker', 'print', { actorLabel, reason: `Onzeker na ${action}: ${call.error}`, expectFrom: [order.status] });
  await sendInternalPrinterError(order, `${action}: ${call.error ?? 'onbekende fout'}`, jobId);
}

async function buildInput(partner: PrintProvider['partner'], order: Order, item: Awaited<ReturnType<typeof load>>['item']): Promise<PrintOrderInput> {
  if (!order.printFileKey) throw new PrintFlowError('Maak eerst het printbestand.');
  // The file may date from before a switch of printer.
  if (!order.printFileKey.endsWith(`.${PRINT_FILE_TYPE[partner]}`))
    throw new PrintFlowError(`Het printbestand is niet voor ${PARTNER_NAMES[partner]} gemaakt (nodig: ${PRINT_FILE_TYPE[partner].toUpperCase()}). Klik eerst op "Printbestand opnieuw maken".`);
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

/** Gelato: quote, then a DRAFT order (orderType "draft"). Printumo: only marks the order as waiting for confirmation. Never a real order. */
export async function createDraftOrder(orderId: string, actorLabel: string, actor: Actor = 'system'): Promise<{ ok: boolean; message: string }> {
  const { order, item } = await load(orderId);
  await assertPrintable(order);
  if (order.status !== 'printbestand_klaar') throw new PrintFlowError(`Een conceptorder kan alleen vanuit "printbestand klaar" (nu: ${order.status}).`);
  const provider = printProvider();
  const input = await buildInput(provider.partner, order, item);
  if (provider.partner === 'printumo') return awaitConfirmation(order, provider, input, actorLabel);

  const quote = await provider.quote(input);
  const quoteJob = await logCall(provider, orderId, 'quote', quote);
  if (!quote.ok) {
    await handleFailure(order, 'offerte', quote, quoteJob.id, actorLabel);
    return { ok: false, message: `Offerte mislukt: ${quote.error}` };
  }

  // The method the customer saw the delivery period for, as long as Gelato still offers it. Otherwise we leave it out and
  // Gelato takes the cheapest one, the same rule as cheapestMethod().
  const promised = order.deliveryEstimate?.shipmentMethodUid;
  const shipmentMethodUid = shipmentMethods(provider.partner, quote.response).some((m) => m.uid === promised) ? promised : null;
  const draft = await provider.createDraft({ ...input, shipmentMethodUid });
  const job = await logCall(provider, orderId, 'draft', draft);
  if (!draft.ok || !draft.externalId) {
    await handleFailure(order, 'conceptorder', { ...draft, error: draft.error ?? 'geen order-id ontvangen' }, job.id, actorLabel);
    return { ok: false, message: `Conceptorder mislukt: ${draft.error ?? 'geen order-id ontvangen'}` };
  }
  await transition(orderId, 'bij_drukker_concept', 'print', {
    actorLabel,
    reason: provider.mode === 'mock' ? 'Dry-run: conceptorder niet echt verstuurd' : `Conceptorder ${draft.externalId}`,
    data: { externalId: draft.externalId, mode: provider.mode, partner: provider.partner },
    expectFrom: ['printbestand_klaar'],
  });
  void actor;
  return { ok: true, message: provider.mode === 'mock' ? 'Dry-run: het volledige verzoek staat hieronder, er is niets verstuurd.' : `Conceptorder ${draft.externalId} aangemaakt.` };
}

// ---------- Printumo: confirm first, then order ----------

/** The print file is ready to be checked. Not one call to Printumo, also not for shipping costs. */
async function awaitConfirmation(order: Order, provider: PrintProvider, input: PrintOrderInput, actorLabel: string) {
  const refusal = printumoRefusal(input);
  if (refusal) {
    const job = await logCall(provider, order.id, 'draft', refusal);
    await handleFailure(order, 'klaarzetten', refusal, job.id, actorLabel);
    return { ok: false, message: `Klaarzetten mislukt: ${refusal.error}` };
  }
  await transition(order.id, 'wacht_op_bevestiging', 'print', {
    actorLabel,
    reason: 'Printbestand klaar om na te kijken. Er is nog niets naar Printumo gestuurd',
    expectFrom: ['printbestand_klaar'],
  });
  return { ok: true, message: 'Klaar om na te kijken. Er is nog niets naar Printumo gestuurd.' };
}

/** Longer than any function on Vercel can run (300 s): a claim older than this belongs to a crashed attempt. */
const CLAIM_MAX_MS = 10 * 60_000;
const SHIPPING_COST_TIMEOUT_MS = 5000;

/**
 * One attempt at a time. The claim is a print_jobs row, written under the lock of the order row, so a double click or a
 * second tab finds it (or the new status) and stops. changeStatus() refuses to cancel while it is there.
 */
async function claimPlacing(orderId: string, provider: PrintProvider): Promise<string> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [current] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId)).for('update');
    if (current?.status !== 'wacht_op_bevestiging') throw new PrintFlowError('Deze bestelling wacht niet (meer) op bevestiging.');
    if (await isBeingPlaced(tx, orderId)) throw new OrderBusyError();
    const [job] = await tx.insert(printJobs).values({ orderId, partner: provider.partner, action: 'confirm', mode: provider.mode, status: PLACING }).returning();
    return job!.id;
  });
}

/**
 * An attempt that never finished (crash, time-out of the function): we do not know whether Printumo has the order, so
 * drukker_onzeker and an internal mail, never a second attempt.
 */
export async function closeStalePlacing(orderId?: string): Promise<number> {
  const db = await getDb();
  const error = 'De vorige poging is afgebroken. Kijk bij Printumo na of de order bestaat';
  const stale = await db
    .select()
    .from(printJobs)
    .where(and(eq(printJobs.status, PLACING), lt(printJobs.createdAt, new Date(Date.now() - CLAIM_MAX_MS)), orderId ? eq(printJobs.orderId, orderId) : undefined));
  for (const job of stale) {
    const { order } = await load(job.orderId);
    // First the status, then the claim (see placePrintumoOrder).
    await handleFailure(order, 'bevestigen', { ok: false, request: null, response: null, externalId: null, status: 'onzeker', trackingUrl: null, error, uncertain: true }, job.id, 'systeem');
    await db.update(printJobs).set({ status: 'fout: onzeker', error }).where(eq(printJobs.id, job.id));
  }
  return stale.length;
}

/** The confirm button for Printumo: this places the order. */
async function placePrintumoOrder(orderId: string, actorLabel: string): Promise<{ ok: boolean; message: string }> {
  await closeStalePlacing(orderId);
  const { order, item } = await load(orderId);
  await assertPrintable(order);
  if (order.status !== 'wacht_op_bevestiging') throw new PrintFlowError('Deze bestelling wacht niet (meer) op bevestiging.');
  const provider = printProvider();
  const blocked = printumoBlocked();
  if (blocked) throw new PrintFlowError(blocked);
  const input = await buildInput('printumo', order, item);
  const jobId = await claimPlacing(orderId, provider);

  // Only for the log (Beheer → Aanroepen); the order goes on without it.
  await logCall(provider, orderId, 'quote', await provider.quote(input, SHIPPING_COST_TIMEOUT_MS));

  const answer = await provider.createDraft(input);
  const call = answer.ok && !answer.externalId ? { ...answer, ok: false, error: 'geen order-id ontvangen', uncertain: true } : answer;
  // First the status, then the claim: if we crash in between, the order can never be sent a second time.
  const release = async () => (await getDb()).update(printJobs).set(outcome(call)).where(eq(printJobs.id, jobId));
  if (!call.ok) {
    await handleFailure(order, 'bevestigen', call, jobId, actorLabel);
    await release();
    return { ok: false, message: `Bevestigen mislukt: ${call.error}` };
  }
  const warnings = call.warnings?.length ? ` Waarschuwing van de drukker: ${call.warnings.join('; ')}` : '';
  const text = provider.mode === 'mock' ? 'Dry-run: order niet echt naar Printumo gestuurd' : `${env().platform.vercelEnv === 'production' ? 'Order' : 'Sandbox-order'} ${call.externalId} geplaatst bij Printumo${warnings && `.${warnings}`}`;
  await transition(orderId, 'in_productie', 'print', {
    actorLabel,
    reason: text,
    data: { externalId: call.externalId, mode: provider.mode, partner: provider.partner, ...(warnings ? { warnings: call.warnings } : {}) },
    expectFrom: ['wacht_op_bevestiging'],
  });
  await release();
  return { ok: true, message: `${text}.` };
}

/** The order at the printer, and the printer it was sent to: not necessarily the one that is active now. */
async function latestDraft(orderId: string) {
  const db = await getDb();
  const [job] = await db
    .select()
    .from(printJobs)
    .where(and(eq(printJobs.orderId, orderId), inArray(printJobs.action, ['draft', 'confirm']), isNotNull(printJobs.externalId)))
    .orderBy(desc(printJobs.createdAt))
    .limit(1);
  return job ? { externalId: job.externalId!, mode: job.mode, provider: printProviderFor(asPartner(job.partner)) } : null;
}

/** imageOrderIdOf() in SQL. */
const imageOrderIdSql = sql<string | null>`${printJobs.response}->'body'->'data'->>'id'`;

/** Printumo accepted the order, but we do not know its order id (yet). */
export function isLostOrder(job: Pick<PrintJob, 'partner' | 'action' | 'status' | 'externalId' | 'response'>): boolean {
  return job.partner === 'printumo' && job.action === 'confirm' && job.status === 'fout: onzeker' && !job.externalId && !!imageOrderIdOf(job.response);
}

/** Only the LAST attempt counts: after a newer one, an earlier answer says nothing about the order anymore. */
async function lostOrder(order: Order): Promise<PrintJob | null> {
  if (!['drukker_onzeker', 'in_productie', 'verzonden'].includes(order.status)) return null;
  const db = await getDb();
  const [job] = await db
    .select()
    .from(printJobs)
    .where(and(eq(printJobs.orderId, order.id), inArray(printJobs.action, ['draft', 'confirm'])))
    .orderBy(desc(printJobs.createdAt))
    .limit(1);
  return job && isLostOrder(job) ? job : null;
}

/**
 * Finds the order id of a lost order with its image order id, and puts the order in production. Only reads at Printumo,
 * never a second order. The one case where "drukker onzeker" solves itself: Printumo's own answer says what happened.
 */
async function recoverOrder(order: Order, lost: PrintJob, actorLabel: string): Promise<{ ok: boolean; message: string }> {
  const provider = printProviderFor('printumo');
  if (lost.mode !== 'mock' && provider.mode === 'mock') return { ok: false, message: notConnected('printumo') };
  if (!provider.findOrder) return { ok: false, message: 'Er is nog geen order bij de drukker.' };
  const found = await provider.findOrder(imageOrderIdOf(lost.response)!);
  const job = await logCall(provider, order.id, 'status', found);
  if (!found.ok || !found.externalId) {
    await logEvent(await getDb(), { orderId: order.id, type: 'drukker', actor: actorLabel, reason: `Order-id zoeken mislukt: ${found.error}`, data: { jobId: job.id } });
    return { ok: false, message: `Order-id zoeken mislukt: ${found.error}` };
  }
  const { externalId } = found;
  // First the status, then the id: after a crash in between, the next time does both again.
  await transition(order.id, 'in_productie', 'print', {
    actorLabel,
    reason: `Order ${externalId} teruggevonden bij Printumo`,
    data: { externalId, jobId: lost.id },
    expectFrom: ['drukker_onzeker'],
  });
  await (await getDb()).update(printJobs).set({ externalId, status: 'aanvaard', error: null }).where(eq(printJobs.id, lost.id));
  return { ok: true, message: `Order ${externalId} teruggevonden bij Printumo.` };
}

const notConnected = (partner: PrintPartner) => `Deze order staat bij ${PARTNER_NAMES[partner]}, maar die koppeling is nu niet actief. Kijk bij Beheer → Systeem.`;

/**
 * Only via the admin button. Gelato: turns the draft into a real (paid) order, only with PRINT_MODE=live.
 * Printumo: places the order; which key is allowed where is decided in lib/env.ts.
 */
export async function confirmDraftOrder(orderId: string, actorLabel: string): Promise<{ ok: boolean; message: string }> {
  const { order } = await load(orderId);
  await assertPrintable(order);
  if (order.status === 'wacht_op_bevestiging') return placePrintumoOrder(orderId, actorLabel);
  const draft = await latestDraft(orderId);
  const provider = draft?.provider ?? printProvider();
  if (provider.partner === 'printumo') throw new PrintFlowError('Deze bestelling wacht niet (meer) op bevestiging.');
  // The mode of Gelato itself: this also works for a running draft while Printumo is the active printer.
  if (provider.mode !== 'live') throw new PrintFlowError('Bevestigen kan alleen met PRINT_MODE=live en een Gelato-sleutel.');
  if (order.status !== 'bij_drukker_concept') throw new PrintFlowError('Er is geen conceptorder om te bevestigen.');
  if (!draft) throw new PrintFlowError('Geen order-id van de drukker gevonden.');
  const { externalId } = draft;
  const call = await provider.confirmDraft(externalId);
  const job = await logCall(provider, orderId, 'confirm', call);
  if (!call.ok) {
    await handleFailure(order, 'bevestigen', call, job.id, actorLabel);
    return { ok: false, message: `Bevestigen mislukt: ${call.error}` };
  }
  await transition(orderId, 'in_productie', 'print', { actorLabel, reason: `Order ${externalId} bevestigd bij de drukker`, expectFrom: ['bij_drukker_concept'] });
  return { ok: true, message: 'Order bevestigd bij de drukker.' };
}

/** Fetches the status at the printer (button in /beheer, and after every webhook). */
export async function refreshPrintStatus(orderId: string, actorLabel: string): Promise<{ ok: boolean; message: string }> {
  return refresh(orderId, actorLabel);
}

/** `list`: the orders found in one look at the printer's list (checkPrintumoOrders), so they need no call of their own. */
async function refresh(orderId: string, actorLabel: string, list?: Map<string, PrintCall>): Promise<{ ok: boolean; message: string }> {
  const { order } = await load(orderId);
  await assertPrintable(order);
  const lost = await lostOrder(order);
  if (lost) {
    const found = await recoverOrder(order, lost, actorLabel);
    if (!found.ok) return found;
    // Now it is an ordinary order. The order is found, whatever this second question gives.
    const status = await refresh(orderId, actorLabel);
    return { ok: true, message: `${found.message} ${status.message}` };
  }
  // An id from before the order was put back belongs to an earlier attempt.
  const draft = order.status === 'wacht_op_bevestiging' ? null : await latestDraft(orderId);
  if (!draft) return { ok: false, message: 'Er is nog geen order bij de drukker.' };
  const { provider, externalId } = draft;
  // A really sent order may not get an invented status because the key or PRINT_MODE is gone.
  if (draft.mode !== 'mock' && provider.mode === 'mock')
    return { ok: false, message: notConnected(provider.partner) };
  const call = list?.get(externalId) ?? (await provider.getStatus(externalId, { listChecked: !!list }));
  const job = await logCall(provider, orderId, 'status', call);
  if (!call.ok) {
    await logEvent(await getDb(), { orderId, type: 'drukker', actor: actorLabel, reason: `Status ophalen mislukt: ${call.error}`, data: { jobId: job.id } });
    return { ok: false, message: `Status ophalen mislukt: ${call.error}` };
  }
  return applyPrinterStatus(order, mapPrinterStatus(provider.partner, call.status), call.trackingUrl, actorLabel, call.status);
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

/** Webhook of a printer (for Printumo also with the image order id): we only use it as a trigger and always fetch the real status ourselves. */
export async function handlePrinterWebhook(externalId: string, partner: PrintPartner = 'gelato'): Promise<'onbekend' | 'verwerkt'> {
  assertWinkel();
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(externalId)) return 'onbekend';
  const db = await getDb();
  const [job] = await db
    .select()
    .from(printJobs)
    .where(and(eq(printJobs.partner, partner), partner === 'printumo' ? or(eq(printJobs.externalId, externalId), and(eq(printJobs.action, 'confirm'), eq(imageOrderIdSql, externalId))) : eq(printJobs.externalId, externalId)))
    .limit(1);
  if (!job) return 'onbekend';
  await refreshPrintStatus(job.orderId, `${partner}-webhook`);
  return 'verwerkt';
}

const CHECK_BUDGET_MS = 240_000;

/**
 * Fetches the status of every order at Printumo that is not delivered or cancelled yet. Printumo sends each webhook only
 * once, so the daily task (app/api/cron/printumo) does this too. The list of orders is fetched once for all of them; only
 * an order that is not in it (too old) gets a call of its own. The longest untouched first; what does not fit in the time
 * is for the next run.
 */
export async function checkPrintumoOrders(actorLabel: string): Promise<{ checked: number; failed: number; skipped: number }> {
  assertWinkel();
  const result = { checked: 0, failed: 0, skipped: 0 };
  if (printProviderFor('printumo').mode === 'mock') return result;
  await closeStalePlacing();
  const db = await getDb();
  const open = await db
    .select({ id: orders.id, number: orders.number })
    .from(orders)
    .where(
      and(
        inArray(orders.status, ['bij_drukker_concept', 'in_productie', 'verzonden', 'drukker_onzeker']),
        exists(
          db
            .select({ id: printJobs.id })
            .from(printJobs)
            .where(and(eq(printJobs.orderId, orders.id), eq(printJobs.partner, 'printumo'), or(isNotNull(printJobs.externalId), and(eq(printJobs.action, 'confirm'), isNotNull(imageOrderIdSql))))),
        ),
      ),
    )
    .orderBy(asc(orders.updatedAt));
  const end = Date.now() + CHECK_BUDGET_MS;
  const eachInTime = async <T extends { number: string }>(list: T[], work: (o: T) => Promise<void>) => {
    for (const o of list) {
      if (Date.now() > end) {
        result.skipped++;
        continue;
      }
      try {
        await work(o);
      } catch (e) {
        result.failed++;
        console.error(`[printumo] status van ${o.number} niet opgehaald:`, e instanceof Error ? e.message : e);
      }
    }
  };

  // First which order ids to look for, also for orders whose id we do not know yet.
  const sent: { id: string; number: string; externalId: string }[] = [];
  await eachInTime(open, async (o) => {
    const { order } = await load(o.id);
    const lost = await lostOrder(order);
    if (lost) {
      await assertPrintable(order);
      if (!(await recoverOrder(order, lost, actorLabel)).ok) {
        result.failed++;
        return;
      }
    }
    // Put back and sent to Gelato afterwards: then it is no longer an order at Printumo.
    const draft = await latestDraft(o.id);
    if (draft?.provider.partner === 'printumo') sent.push({ ...o, externalId: draft.externalId });
  });
  if (!sent.length) return result;

  const list = await printProviderFor('printumo').getStatuses!(sent.map((o) => o.externalId));
  if (list.error) console.error('[printumo] orderlijst niet (helemaal) gelezen:', list.error);
  await eachInTime(sent, async (o) => {
    // Without the list there is no point in asking for every order separately: the next run tries again.
    if ((!list.error || list.found.has(o.externalId)) && (await refresh(o.id, actorLabel, list.found)).ok) result.checked++;
    else result.failed++;
  });
  return result;
}

/**
 * MOCK ONLY: pretend the printer reports a status, to test the whole flow (incl. the shipped mail) without Gelato.
 * Refuses to run when PRINT_MODE is not mock.
 */
export async function simulatePrinterStatus(orderId: string, raw: 'in_production' | 'shipped' | 'delivered' | 'failed', actorLabel: string) {
  if (printProvider().mode !== 'mock') throw new PrintFlowError('Simuleren kan alleen in nepmodus.');
  const { order } = await load(orderId);
  await assertPrintable(order);
  const draft = await latestDraft(orderId);
  const provider = draft?.provider ?? printProvider();
  if (provider.mode !== 'mock' || (draft && draft.mode !== 'mock')) throw new PrintFlowError('Simuleren kan niet: deze order is echt naar de drukker gestuurd.');
  const trackingUrl = raw === 'shipped' || raw === 'delivered' ? `https://example.test/track/${order.number}` : null;
  await logCall(provider, orderId, 'status', {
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

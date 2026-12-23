'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { contactRequests, orders } from '@/db/schema';
import { adminActor, assertAdmin } from '@/lib/admin/auth';
import { env } from '@/lib/env';
import { authProvider } from '@/lib/integrations/auth';
import { createDevSession } from '@/lib/integrations/auth/mock';
import { DISCOUNT_APPLIES_TO, DISCOUNT_KINDS, DISCOUNT_MAX_CENTS, DISCOUNT_MIN_CENTS, describeRule, parseEuros } from '@/lib/discount';
import { brusselsDate, createCode, disableCode } from '@/lib/orders/discount';
import { logEvent, OrderBusyError } from '@/lib/orders/service';
import { transition } from '@/lib/orders/transition';
import type { Actor, OrderStatus } from '@/lib/orders/status';
import { allowedTargets, isOrderStatus } from '@/lib/orders/status';
import { sendOrderConfirmation, sendPaymentProblem, sendShipped } from '@/lib/orders/notifications';
import { correctGiftCard, disableGiftCard, giftCardDetail, parseCorrection, setGiftCardRecipient } from '@/lib/gift-cards/admin';
import { isPaidCard, sendDueGiftCards, sendGiftCard, sendPlannedNotice } from '@/lib/gift-cards/mails';
import { rateLimit, refundRateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';
import { siteUrl } from '@/lib/email/send';
import { assertWinkel } from '@/lib/site-mode';
import { saveSetting } from '@/lib/settings/service';
import { SETTING_LABELS, type SettingKey } from '@/lib/settings/schema';

export type ActionState = { ok?: string; error?: string };

async function loadOrder(id: string) {
  const db = await getDb();
  const [o] = await db.select().from(orders).where(eq(orders.id, id));
  if (!o) throw new Error('Bestelling niet gevonden');
  return o;
}

const done = (id: string, ok: string): ActionState => {
  revalidatePath(`/beheer/bestellingen/${id}`);
  return { ok };
};

// ---------- login ----------

export async function devLoginAction() {
  assertWinkel();
  await createDevSession(); // throws unless dev login is allowed
  redirect('/beheer/bestellingen');
}

export async function logoutAction() {
  assertWinkel();
  await authProvider().signOut();
  redirect('/beheer/login');
}

/** `email` and `sentAt` (ms) are set once a code was requested: the form then shows the code step. */
export type LoginCodeState = { email?: string; sentAt?: number; error?: string };

const TOO_MANY_LOGINS = 'Te veel pogingen. Probeer het over een kwartier opnieuw.';
const LOGIN_WINDOW = 900;
/** Default lifetime of a code at Supabase. Only used to pick the clearest message; Supabase itself decides. */
const CODE_LIFETIME_MS = 3600_000;

export async function requestCodeAction(prev: LoginCodeState, form: FormData): Promise<LoginCodeState> {
  assertWinkel();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const step = { email: prev.email, sentAt: prev.sentAt }; // an error keeps the current step on screen
  if (!(await rateLimit('beheer-login', await clientIp(), 5, LOGIN_WINDOW)).ok) return { ...step, error: TOO_MANY_LOGINS };
  if (!z.email().safeParse(email).success) return { ...step, error: 'Vul een geldig e-mailadres in.' };
  // Never reveal who is an admin: every address gets the same second step, also when nothing was sent.
  if (env().ADMIN_EMAILS.includes(email)) {
    try {
      await authProvider().sendCode(email, `${siteUrl()}/beheer/auth/callback`);
    } catch (e) {
      console.error('[beheer] inlogcode versturen mislukt', e instanceof Error ? e.message : e);
    }
  }
  return { email, sentAt: Date.now() };
}

export async function verifyCodeAction(_prev: LoginCodeState, form: FormData): Promise<LoginCodeState> {
  assertWinkel();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  const sentAt = Number(form.get('sentAt')) || 0;
  const fail = (error: string): LoginCodeState => ({ email, sentAt, error });
  // Supabase decides the length per project (6 to 10 digits): https://supabase.com/docs/guides/local-development/cli/config
  if (!/^\d{6,10}$/.test(code)) return fail('Dat is geen geldige code. Vul alle cijfers in van de code uit je mail.');

  // Count first, give back after a right code. Per visitor, and per address against guessing from many computers.
  const limits = [['beheer-code-ip', await clientIp(), 10], ['beheer-code-adres', email, 20]] as const;
  for (const [bucket, subject, max] of limits) if (!(await rateLimit(bucket, subject, max, LOGIN_WINDOW)).ok) return fail(TOO_MANY_LOGINS);

  // An address without access gets the same answer as a wrong code, and Supabase is not even asked.
  const allowed = (address: string) => env().ADMIN_EMAILS.includes(address);
  const result = allowed(email) ? await authProvider().verifyCode(email, code) : ({ ok: false, reason: 'invalid' } as const);
  if (!result.ok) {
    if (result.reason === 'rate') return fail(TOO_MANY_LOGINS);
    if (result.reason === 'error') return fail('Inloggen lukt nu even niet. Probeer het zo opnieuw.');
    if (Date.now() - sentAt >= CODE_LIFETIME_MS) return fail('Deze code is verlopen. Vraag hieronder een nieuwe aan.');
    return fail('Deze code klopt niet of is niet meer geldig. Neem de code uit de laatste mail, of vraag een nieuwe aan.');
  }
  if (!allowed(result.email)) {
    await authProvider().signOut();
    return fail('Dit adres heeft geen toegang tot het beheer.');
  }
  for (const [bucket, subject] of limits) await refundRateLimit(bucket, subject, LOGIN_WINDOW);
  redirect('/beheer/bestellingen');
}

// ---------- orders ----------

export async function addNoteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('orderId'));
  const note = String(form.get('note') ?? '').trim();
  if (!note) return { error: 'De notitie is leeg.' };
  if (note.length > 2000) return { error: 'Maximaal 2000 tekens.' };
  await loadOrder(id);
  await logEvent(await getDb(), { orderId: id, type: 'notitie', actor: adminActor(admin), reason: note });
  return done(id, 'Notitie toegevoegd.');
}

/** Says so when the order moved on in the meantime (another tab, or just being sent to the printer). */
async function adminTransition(id: string, from: OrderStatus, to: OrderStatus, actorLabel: string, reason: string, ok: string): Promise<ActionState> {
  try {
    const { changed } = await transition(id, to, 'admin' satisfies Actor, { actorLabel, reason, expectFrom: [from] });
    if (changed) return done(id, ok);
  } catch (e) {
    if (!(e instanceof OrderBusyError)) throw e;
    // A crashed attempt would keep the order busy forever.
    const { closeStalePlacing } = await import('@/lib/print/service');
    if (!(await closeStalePlacing(id))) return { error: e.message };
  }
  revalidatePath(`/beheer/bestellingen/${id}`);
  return { error: 'De status van deze bestelling is intussen veranderd. Kijk de pagina na en probeer opnieuw.' };
}

export async function changeStatusAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('orderId'));
  const to = String(form.get('to'));
  const reason = String(form.get('reason') ?? '').trim();
  if (!isOrderStatus(to)) return { error: 'Kies een status.' };
  if (reason.length < 3) return { error: 'Een reden is verplicht.' };
  const order = await loadOrder(id);
  if (!allowedTargets(order.status, 'admin').includes(to)) return { error: `Van ${order.status} naar ${to} is niet toegestaan.` };
  return adminTransition(id, order.status, to, adminActor(admin), reason, 'Status aangepast.');
}

export async function cancelOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('orderId'));
  const reason = String(form.get('reason') ?? '').trim();
  if (reason.length < 3) return { error: 'Een reden is verplicht.' };
  const order = await loadOrder(id);
  if (!allowedTargets(order.status, 'admin').includes('geannuleerd')) return { error: 'Deze bestelling kan niet (meer) geannuleerd worden.' };
  return adminTransition(id, order.status, 'geannuleerd', adminActor(admin), reason, 'Bestelling geannuleerd. Was ze betaald? Betaal dan terug in het Mollie-dashboard en zet daarna de status op terugbetaald.');
}

export async function setTrackingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('orderId'));
  const url = String(form.get('trackingUrl') ?? '').trim();
  if (url && !/^https:\/\/\S+$/.test(url)) return { error: 'Gebruik een volledige https-link.' };
  await loadOrder(id);
  const db = await getDb();
  await db.update(orders).set({ trackingUrl: url || null, updatedAt: new Date() }).where(eq(orders.id, id));
  await logEvent(db, { orderId: id, type: 'actie', actor: adminActor(admin), reason: url ? 'Track-en-trace-link ingesteld' : 'Track-en-trace-link verwijderd', data: { url } });
  return done(id, 'Track-en-trace opgeslagen.');
}

export async function resendMailAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('orderId'));
  const type = String(form.get('type'));
  const order = await loadOrder(id);
  const actor = adminActor(admin);
  const key = `order:${id}:${type}:opnieuw:${Date.now()}`;
  let res;
  if (type === 'bestelbevestiging') res = await sendOrderConfirmation(order, actor, key);
  else if (type === 'betaling_mislukt' || type === 'betaling_verlopen' || type === 'betaling_geannuleerd') res = await sendPaymentProblem(order, type, actor, key);
  else if (type === 'verzonden') res = await sendShipped(order, actor, key);
  else return { error: 'Onbekend mailtype.' };
  await logEvent(await getDb(), { orderId: id, type: 'actie', actor, reason: `Mail opnieuw verstuurd: ${type}`, data: { status: res?.status } });
  return res?.status === 'fout' ? { error: `Versturen mislukt: ${res.error}` } : done(id, 'Mail opnieuw verstuurd.');
}

// ---------- contact ----------

export async function markContactHandledAction(form: FormData): Promise<void> {
  await assertAdmin();
  const id = String(form.get('id'));
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const db = await getDb();
  await db.update(contactRequests).set({ handledAt: new Date() }).where(eq(contactRequests.id, id));
  revalidatePath('/beheer/contact');
}

// ---------- print file and printer (phase 6) ----------

async function printAction(form: FormData, run: (id: string, actor: string) => Promise<{ ok: boolean; message: string }>): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('orderId'));
  try {
    const r = await run(id, adminActor(admin));
    revalidatePath(`/beheer/bestellingen/${id}`);
    return r.ok ? { ok: r.message } : { error: r.message };
  } catch (e) {
    revalidatePath(`/beheer/bestellingen/${id}`);
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export async function makePrintFileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return printAction(form, async (id, actor) => {
    const { generatePrintFile } = await import('@/lib/print/service');
    const r = await generatePrintFile(id, actor, 'admin');
    return { ok: true, message: `Printbestand gemaakt (${Math.round(r.bytes / 1024)} kB).` };
  });
}

export async function createDraftAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return printAction(form, async (id, actor) => (await import('@/lib/print/service')).createDraftOrder(id, actor, 'admin'));
}

export async function confirmDraftAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await assertAdmin();
  const id = String(form.get('orderId'));
  const order = await loadOrder(id);
  // Second confirmation: the admin must type the order number.
  if (String(form.get('nummer') ?? '').trim() !== order.number) return { error: `Typ ${order.number} om te bevestigen.` };
  return printAction(form, async (oid, actor) => (await import('@/lib/print/service')).confirmDraftOrder(oid, actor));
}

export async function refreshPrintStatusAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return printAction(form, async (id, actor) => (await import('@/lib/print/service')).refreshPrintStatus(id, actor));
}

export async function simulatePrinterAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const raw = String(form.get('raw'));
  if (!['in_production', 'shipped', 'delivered', 'failed'].includes(raw)) return { error: 'Onbekende status.' };
  return printAction(form, async (id, actor) => (await import('@/lib/print/service')).simulatePrinterStatus(id, raw as 'shipped', actor));
}

// ---------- discount codes (phase 16) ----------

const codeInput = z.object({
  label: z.string().trim().min(1, 'Vul de naam van de tester in.').max(60, 'Maximaal 60 tekens.'),
  expiresOn: z.iso.date('Kies een vervaldatum.').refine((d) => d >= brusselsDate(), 'De vervaldatum ligt in het verleden.'),
  kind: z.enum(DISCOUNT_KINDS, 'Kies een soort korting.'),
  amountCents: z
    .number('Vul een bedrag in euro in, bijvoorbeeld 5 of 7,50.')
    .int()
    .min(DISCOUNT_MIN_CENTS, 'Het bedrag is minstens € 1.')
    .max(DISCOUNT_MAX_CENTS, 'Het bedrag is hoogstens € 200.'),
  appliesTo: z.enum(DISCOUNT_APPLIES_TO, 'Kies waarvoor de code geldt.'),
});

export async function createDiscountCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const parsed = codeInput.safeParse({
    label: form.get('label') ?? '',
    expiresOn: form.get('expiresOn') ?? '',
    kind: form.get('kind'),
    amountCents: parseEuros(String(form.get('amount') ?? '')),
    appliesTo: form.get('appliesTo'),
  });
  if (!parsed.success) return { error: parsed.error.issues.map((i) => i.message).join(' ') };
  const { label, expiresOn, ...rule } = parsed.data;
  const row = await createCode(label, expiresOn, adminActor(admin), rule);
  revalidatePath('/beheer/kortingscodes');
  return { ok: `Code voor ${row.label} (${describeRule(row)}): ${row.code}` };
}

export async function disableDiscountCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await assertAdmin();
  const id = String(form.get('id'));
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: 'Onbekende code.' };
  const ok = await disableCode(id);
  revalidatePath('/beheer/kortingscodes');
  return ok ? { ok: 'Uitgeschakeld.' } : { error: 'Deze code is al gebruikt of uitgeschakeld.' };
}

// ---------- gift cards (phase 18) ----------

const giftCardDone = (id: string, ok: string): ActionState => {
  revalidatePath(`/beheer/cadeaubonnen/${id}`);
  return { ok };
};

export async function sendDueGiftCardsAction(): Promise<ActionState> {
  await assertAdmin();
  const { sent, failed } = await sendDueGiftCards();
  revalidatePath('/beheer/cadeaubonnen');
  if (failed) return { error: `${sent} verstuurd, ${failed} niet gelukt. Open de bon en verstuur de mail opnieuw.` };
  return { ok: sent === 0 ? 'Er staat niets klaar om te versturen.' : `${sent} ${sent === 1 ? 'bon' : 'bonnen'} verstuurd.` };
}

export async function resendGiftCardMailAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await assertAdmin();
  const id = String(form.get('id'));
  const type = String(form.get('type'));
  const card = (await giftCardDetail(id))?.card;
  if (!card || !isPaidCard(card)) return { error: 'Deze bon is niet betaald.' };
  if (card.disabledAt) return { error: 'Deze bon is uitgeschakeld.' };
  const key = `cadeaubon:${id}:${type}:opnieuw:${Date.now()}`;
  let res;
  if (type === 'cadeaubon') res = await sendGiftCard(card, key);
  else if (type === 'cadeaubon_gepland' && card.sendTo === 'ontvanger') res = await sendPlannedNotice(card, key);
  else return { error: 'Onbekend mailtype.' };
  return res.status === 'fout' ? { error: `Versturen mislukt: ${res.error}` } : giftCardDone(id, 'Mail verstuurd.');
}

export async function setGiftCardRecipientAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await assertAdmin();
  const id = String(form.get('id'));
  const email = z.email().max(254).safeParse(String(form.get('recipientEmail') ?? '').trim().toLowerCase());
  if (!email.success) return { error: 'Vul een geldig e-mailadres in.' };
  if (!(await giftCardDetail(id)) || !(await setGiftCardRecipient(id, email.data))) return { error: 'Onbekende bon.' };
  return giftCardDone(id, 'Adres opgeslagen. Er is nog geen mail verstuurd.');
}

export async function disableGiftCardAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await assertAdmin();
  const id = String(form.get('id'));
  if (!(await giftCardDetail(id)) || !(await disableGiftCard(id))) return { error: 'Deze bon is niet betaald of al uitgeschakeld.' };
  return giftCardDone(id, 'Uitgeschakeld.');
}

export async function correctGiftCardAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertAdmin();
  const id = String(form.get('id'));
  const reason = String(form.get('reason') ?? '').trim();
  const cents = parseCorrection(String(form.get('amount') ?? ''));
  if (!cents) return { error: 'Vul een bedrag in, bv. 10 of -5,50.' };
  if (reason.length < 3 || reason.length > 300) return { error: 'Een reden is verplicht (max. 300 tekens).' };
  if (!(await giftCardDetail(id))) return { error: 'Onbekende bon.' };
  if (!(await correctGiftCard(id, cents, reason, adminActor(admin)))) return { error: 'Dat kan niet: het saldo zou onder nul gaan, of de bon is niet betaald.' };
  return giftCardDone(id, 'Saldo aangepast.');
}

// ---------- settings (phase 9): order stop and site notice, since phase 18 also the gift card ----------

async function saveSettingAction(key: SettingKey, input: unknown): Promise<ActionState> {
  const admin = await assertAdmin();
  const res = await saveSetting(key, input, adminActor(admin));
  if (!res.ok) return { error: Object.values(res.errors).join(' ') };
  // Public pages read the settings on every request; this also clears cached routes in the browser.
  revalidatePath('/', 'layout');
  return { ok: res.changed ? `${SETTING_LABELS[key]} opgeslagen.` : 'Niets gewijzigd.' };
}

export async function saveOrderStopAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return saveSettingAction('bestelstop', { enabled: form.get('enabled') === 'on', message: String(form.get('message') ?? '') });
}

export async function saveNoticeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return saveSettingAction('melding', { enabled: form.get('enabled') === 'on', text: String(form.get('text') ?? ''), link: String(form.get('link') ?? '') });
}

export async function saveGiftCardSettingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const number = (key: string) => {
    const text = String(form.get(key) ?? '').trim().replace(',', '.');
    return text === '' ? null : Number(text);
  };
  const cents = (key: string) => {
    const euros = number(key);
    return euros === null ? null : Math.round(euros * 100);
  };
  return saveSettingAction('cadeaubon', { minCents: cents('min'), maxCents: cents('max'), validMonths: number('validMonths') });
}

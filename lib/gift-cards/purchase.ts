import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { giftCardMoves, giftCards, type GiftCard } from '@/db/schema';
import { siteUrl } from '@/lib/email/send';
import { GIFT_MESSAGE_MAX, addMonths, amountProblem, formatDay, lastSendDate } from '@/lib/gift-card';
import { payments as paymentProvider } from '@/lib/integrations/payments';
import { fullName } from '@/lib/orders/address';
import { PaymentStartError, assertPaymentsAvailable } from '@/lib/orders/checkout';
import { brusselsDate, randomCode } from '@/lib/orders/discount';
import type { WebhookOutcome } from '@/lib/orders/payments';
import { MOLLIE_ACTOR } from '@/lib/orders/status';
import { fromMollieAmount } from '@/lib/pricing';
import { randomToken } from '@/lib/security/tokens';
import { assertOrdersOpen, readSettings } from '@/lib/settings/service';
import { giftCardLimits } from '@/lib/settings/schema';
import { assertWinkel } from '@/lib/site-mode';
import { webhookUrl } from '@/lib/webhooks';
import { isPaidCard, sendMailsAfterPayment } from './mails';

/** Buying a gift card (phase 18): form → Mollie → webhook → code, balance and mails. No code without a payment. */

/** Names and message end up in mail subjects and on the card: always one line. */
const oneLine = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, ' ').trim())
    .pipe(z.string().max(max, `Maximaal ${max} tekens.`));
const email = z.string().trim().toLowerCase().pipe(z.email('Vul een geldig e-mailadres in.').max(254));

const purchaseSchema = z
  .object({
    amountCents: z.number({ message: 'Vul een bedrag in.' }),
    buyerFirstName: oneLine(50).refine(Boolean, 'Vul je voornaam in.'),
    buyerLastName: oneLine(50).refine(Boolean, 'Vul je familienaam in.'),
    buyerEmail: email,
    recipientFirstName: oneLine(50).refine(Boolean, 'Vul de voornaam van de ontvanger in.'),
    recipientLastName: oneLine(50).refine(Boolean, 'Vul de familienaam van de ontvanger in.'),
    message: oneLine(GIFT_MESSAGE_MAX).optional().default(''),
    sendTo: z.enum(['koper', 'ontvanger'], { message: 'Kies naar wie we de bon mailen.' }),
    recipientEmail: z.string().optional().default(''),
    sendOn: z.string().optional().default(''),
    acceptTerms: z.literal(true, { message: 'Ga akkoord met de voorwaarden om te bestellen.' }),
  })
  .superRefine((v, ctx) => {
    if (v.sendTo !== 'ontvanger') return;
    if (!email.safeParse(v.recipientEmail).success)
      ctx.addIssue({ code: 'custom', path: ['recipientEmail'], message: 'Vul een geldig e-mailadres in.' });
    if (!z.iso.date().safeParse(v.sendOn).success)
      ctx.addIssue({ code: 'custom', path: ['sendOn'], message: 'Kies een datum.' });
  });
export type GiftCardInput = z.input<typeof purchaseSchema>;

/** The gift card has no minimum and maximum yet (Beheer → Instellingen). */
export class GiftCardsClosedError extends Error {
  constructor() {
    super('De cadeaubon is nu niet te koop.');
    this.name = 'GiftCardsClosedError';
  }
}

export type CreateGiftCardResult = { ok: true; card: GiftCard } | { ok: false; errors: Record<string, string> };

/** Stores the purchase, not paid yet. Amount and date are checked against the settings of this moment. */
export async function createGiftCard(input: unknown): Promise<CreateGiftCardResult> {
  assertWinkel();
  await assertOrdersOpen();
  assertPaymentsAvailable();
  const { cadeaubon } = await readSettings();
  const limits = giftCardLimits(cadeaubon);
  if (!limits) throw new GiftCardsClosedError();

  const parsed = purchaseSchema.safeParse(input);
  const errors: Record<string, string> = {};
  for (const i of parsed.error?.issues ?? []) errors[String(i.path[0])] ??= i.message;
  if (!parsed.success) return { ok: false, errors };
  const v = parsed.data;
  const amount = amountProblem(v.amountCents, limits);
  if (amount) errors.amountCents = amount;
  const today = brusselsDate();
  const last = lastSendDate(today, cadeaubon.validMonths);
  if (v.sendTo === 'ontvanger' && (v.sendOn < today || v.sendOn > last))
    errors.sendOn = `Kies een datum van vandaag tot en met ${formatDay(last)}.`;
  if (Object.keys(errors).length) return { ok: false, errors };

  const db = await getDb();
  const [card] = await db
    .insert(giftCards)
    .values({
      accessToken: randomToken(),
      amountCents: v.amountCents,
      buyerName: fullName({ firstName: v.buyerFirstName, lastName: v.buyerLastName }),
      buyerFirstName: v.buyerFirstName,
      buyerLastName: v.buyerLastName,
      buyerEmail: v.buyerEmail,
      recipientName: fullName({ firstName: v.recipientFirstName, lastName: v.recipientLastName }),
      recipientFirstName: v.recipientFirstName,
      recipientLastName: v.recipientLastName,
      message: v.message || null,
      sendTo: v.sendTo,
      recipientEmail: v.sendTo === 'ontvanger' ? email.parse(v.recipientEmail) : null,
      sendOn: v.sendTo === 'ontvanger' ? v.sendOn : null,
      validMonths: cadeaubon.validMonths,
    })
    .returning();
  return { ok: true, card: card! };
}

/** Short reference for the customer, Mollie and /beheer. */
export const giftCardReference = (c: Pick<GiftCard, 'id'>) => c.id.slice(0, 8).toUpperCase();

export const giftCardUrl = (c: Pick<GiftCard, 'id' | 'accessToken'>) =>
  `${siteUrl()}/cadeaubon/${c.id}?t=${encodeURIComponent(c.accessToken)}`;

const ENDED = ['failed', 'canceled', 'expired'];

/** First attempt, or again after a payment that failed, expired or was stopped. */
export const canPayGiftCard = (c: Pick<GiftCard, 'code' | 'paymentAttempts' | 'paymentStatus'>) =>
  !c.code && (c.paymentAttempts === 0 || ENDED.includes(c.paymentStatus));

/** Docs: https://docs.mollie.com/reference/create-payment */
export async function startGiftCardPayment(id: string): Promise<{ checkoutUrl: string }> {
  assertWinkel();
  await assertOrdersOpen();
  assertPaymentsAvailable();
  const db = await getDb();
  const [card] = await db.select().from(giftCards).where(eq(giftCards.id, id));
  if (!card || !canPayGiftCard(card)) throw new PaymentStartError('Deze cadeaubon kan nu niet betaald worden.');
  const attempt = card.paymentAttempts + 1;
  const p = await paymentProvider().createPayment({
    amountCents: card.amountCents,
    description: `Taper cadeaubon ${giftCardReference(card)}`,
    redirectUrl: giftCardUrl(card),
    webhookUrl: webhookUrl('/api/webhooks/mollie'),
    metadata: { giftCardId: card.id },
    idempotencyKey: `cadeaubon:${card.id}:poging:${attempt}`,
  });
  if (!p.checkoutUrl) throw new PaymentStartError('Geen betaallink ontvangen');
  // A double click gets the same payment from Mollie (same key); only the first one is written.
  await db
    .update(giftCards)
    .set({ molliePaymentId: p.id, paymentStatus: p.status, paymentAttempts: attempt, updatedAt: new Date() })
    .where(and(eq(giftCards.id, card.id), eq(giftCards.paymentAttempts, card.paymentAttempts)));
  return { checkoutUrl: p.checkoutUrl };
}

/**
 * The gift card part of the Mollie webhook (lib/orders/payments.ts calls it for a payment that belongs to no order). Same
 * rules as for orders: fetch the payment ourselves and check amount, currency and metadata. Any number of times is fine.
 */
export async function processGiftCardPayment(molliePaymentId: string): Promise<{ outcome: WebhookOutcome }> {
  const db = await getDb();
  const [card] = await db.select().from(giftCards).where(eq(giftCards.molliePaymentId, molliePaymentId));
  if (!card) return { outcome: 'onbekend' };
  const remote = await paymentProvider().getPayment(molliePaymentId);
  if (!remote) return { outcome: 'onbekend' };
  const meta = remote.metadata as { giftCardId?: unknown } | null;
  if (
    meta?.giftCardId !== card.id ||
    remote.amount.currency !== 'EUR' ||
    fromMollieAmount(remote.amount.value) !== card.amountCents
  ) {
    console.error(`[mollie] afwijking bij cadeaubon ${giftCardReference(card)}: bedrag, valuta of metadata klopt niet`);
    return { outcome: 'afwijking' };
  }
  if (remote.status === 'paid') {
    const paidAt = new Date(remote.paidAt ?? Date.now());
    const issued = await issue(card, paidAt);
    const [paid] = await db.select().from(giftCards).where(eq(giftCards.id, card.id));
    // Also when the code already existed: if the first webhook stopped halfway, the mails still go out now (once).
    if (paid && isPaidCard(paid)) await sendMailsAfterPayment(paid);
    return { outcome: issued ? 'verwerkt' : 'ongewijzigd' };
  }
  if (!ENDED.includes(remote.status)) return { outcome: 'genegeerd' };
  const changed = await db
    .update(giftCards)
    .set({ paymentStatus: remote.status, updatedAt: new Date() })
    .where(
      and(
        eq(giftCards.id, card.id),
        isNull(giftCards.code),
        inArray(giftCards.paymentStatus, ['open', 'pending', 'authorized']),
      ),
    )
    .returning({ id: giftCards.id });
  return { outcome: changed.length ? 'verwerkt' : 'ongewijzigd' };
}

/** Code, last day and balance, once: of two webhooks at the same moment only one wins. */
async function issue(card: GiftCard, paidAt: Date): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const won = await tx
      .update(giftCards)
      .set({
        code: randomCode('TAPER-BON'),
        expiresOn: addMonths(brusselsDate(paidAt), card.validMonths),
        balanceCents: card.amountCents,
        paymentStatus: 'paid',
        paidAt,
        updatedAt: new Date(),
      })
      .where(and(eq(giftCards.id, card.id), isNull(giftCards.code)))
      .returning({ id: giftCards.id });
    if (!won.length) return false;
    await tx
      .insert(giftCardMoves)
      .values({
        giftCardId: card.id,
        type: 'aankoop',
        amountCents: card.amountCents,
        actor: MOLLIE_ACTOR,
        reason: `Betaald (${card.molliePaymentId})`,
      });
    return true;
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isGiftCardId = (v: string) => UUID.test(v);

export async function findGiftCardForBuyer(id: string, token: string): Promise<GiftCard | null> {
  if (!isGiftCardId(id) || !token || token.length > 100) return null;
  const [c] = await (
    await getDb()
  )
    .select()
    .from(giftCards)
    .where(and(eq(giftCards.id, id), eq(giftCards.accessToken, token)));
  return c ?? null;
}

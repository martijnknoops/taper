import { and, eq, gte, isNull, sql } from 'drizzle-orm';
import { getDb, type Db } from '@/db/client';
import { giftCardMoves, giftCards, orders, type GiftCard, type Order } from '@/db/schema';
import { GIFT_CARD_MESSAGES, normalizeGiftCode, type GiftCardReason } from '@/lib/gift-card';
import { CODE_BUCKET, MAX_WRONG_PER_HOUR, TOO_MANY_WRONG, brusselsDate } from '@/lib/orders/discount';
import type { OrderStatus } from '@/lib/orders/status';
import { rateLimit, refundRateLimit } from '@/lib/security/rate-limit';

/**
 * Using a gift card (phase 18). The balance only changes here and in purchase.ts / admin.ts, always together with a row
 * in gift_card_moves in the same transaction.
 *
 * Same life as a discount code (phase 16): the amount is taken off the card when the order is made ("gebruik"), and put
 * back when the payment fails, expires or is cancelled ("vrijgave"). One conditional UPDATE decides, so two orders at the
 * same moment can never use more than the balance together.
 */
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type DbOrTx = Db | Tx;

export class GiftCardError extends Error {
  constructor(public reason: GiftCardReason) {
    super(GIFT_CARD_MESSAGES[reason]);
    this.name = 'GiftCardError';
  }
}

export type GiftCardStatus = 'niet_betaald' | 'actief' | 'op' | 'verlopen' | 'uitgeschakeld';
export const GIFT_CARD_STATUS_LABELS: Record<GiftCardStatus, string> = {
  niet_betaald: 'Niet betaald',
  actief: 'Actief',
  op: 'Saldo op',
  verlopen: 'Verlopen',
  uitgeschakeld: 'Uitgeschakeld',
};

/** The card works up to and including its last day, in Belgian time. */
export function giftCardStatus(
  c: Pick<GiftCard, 'code' | 'expiresOn' | 'balanceCents' | 'disabledAt'>,
  now: Date = new Date(),
): GiftCardStatus {
  if (!c.code || !c.expiresOn) return 'niet_betaald';
  if (c.disabledAt) return 'uitgeschakeld';
  if (c.expiresOn < brusselsDate(now)) return 'verlopen';
  return c.balanceCents > 0 ? 'actief' : 'op';
}

const REASON: Record<Exclude<GiftCardStatus, 'actief'>, GiftCardReason> = {
  niet_betaald: 'onbekend',
  op: 'op',
  verlopen: 'verlopen',
  uitgeschakeld: 'uitgeschakeld',
};

export async function findGiftCard(code: string, db?: DbOrTx): Promise<GiftCard | null> {
  const [row] = await (db ?? (await getDb())).select().from(giftCards).where(eq(giftCards.code, code));
  return row ?? null;
}

/** The card, if it can be used now. Takes nothing off it. Throws GiftCardError otherwise. */
export async function usableGiftCard(input: string, db?: DbOrTx): Promise<GiftCard> {
  const code = normalizeGiftCode(input);
  const card = code ? await findGiftCard(code, db) : null;
  const status = card ? giftCardStatus(card) : 'niet_betaald';
  if (!card || status !== 'actief') throw new GiftCardError(status === 'actief' ? 'onbekend' : REASON[status]);
  return card;
}

export type GiftCardCheck =
  { ok: true; code: string; balanceCents: number; expiresOn: string } | { ok: false; message: string };

/** Check for visitors; wrong codes count for the same limit per visitor as wrong discount codes. */
export async function checkGiftCardForVisitor(input: string, subject: string): Promise<GiftCardCheck> {
  if (!(await rateLimit(CODE_BUCKET, subject, MAX_WRONG_PER_HOUR, 3600)).ok)
    return { ok: false, message: TOO_MANY_WRONG };
  try {
    const card = await usableGiftCard(input);
    await refundRateLimit(CODE_BUCKET, subject, 3600);
    return { ok: true, code: card.code!, balanceCents: card.balanceCents, expiresOn: card.expiresOn! };
  } catch (e) {
    if (e instanceof GiftCardError) return { ok: false, message: e.message };
    throw e;
  }
}

/** What this order holds of its gift card at this moment (taken off minus put back). */
export async function heldByOrder(db: DbOrTx, orderId: string): Promise<number> {
  const [row] = await db
    .select({ cents: sql<number>`coalesce(-sum(${giftCardMoves.amountCents}), 0)::int` })
    .from(giftCardMoves)
    .where(eq(giftCardMoves.orderId, orderId));
  return row!.cents;
}

type GiftOrder = Pick<Order, 'id' | 'number' | 'giftCardCode' | 'giftCardCents'>;

/**
 * Takes the amount of this order off the card. Again for the same order changes nothing. Needs a transaction: the order
 * row is locked first, so two attempts for one order wait for each other.
 * `paid`: the payment already came in, so an expired or disabled card no longer matters, only the balance.
 */
export async function reserveGiftCard(tx: Tx, order: GiftOrder, { paid = false } = {}): Promise<void> {
  if (!order.giftCardCode) return;
  await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, order.id)).for('update');
  const need = order.giftCardCents - (await heldByOrder(tx, order.id));
  if (need <= 0) return;
  const [card] = await tx
    .update(giftCards)
    .set({ balanceCents: sql`${giftCards.balanceCents} - ${need}`, updatedAt: new Date() })
    .where(
      and(
        eq(giftCards.code, order.giftCardCode),
        gte(giftCards.balanceCents, need),
        ...(paid ? [] : [isNull(giftCards.disabledAt), gte(giftCards.expiresOn, brusselsDate())]),
      ),
    )
    .returning({ id: giftCards.id });
  if (!card) {
    await usableGiftCard(order.giftCardCode, tx); // throws the exact reason
    throw new GiftCardError('gewijzigd'); // the card works, but the balance is too low for this order
  }
  await tx
    .insert(giftCardMoves)
    .values({
      giftCardId: card.id,
      type: 'gebruik',
      amountCents: -need,
      orderId: order.id,
      actor: 'klant',
      reason: `Bestelling ${order.number}`,
    });
}

/** Statuses in which an order may not hold anything: never paid, or cancelled or refunded afterwards. */
const RELEASE: OrderStatus[] = ['concept', 'betaling_mislukt', 'verlopen', 'geannuleerd', 'terugbetaald'];

/** Puts back what this order took off its card, unless its payment is still running or it is paid. Returns the amount. */
export async function releaseGiftCard(tx: Tx, orderId: string): Promise<number> {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
  if (!order?.giftCardCode || !RELEASE.includes(order.status)) return 0;
  const held = await heldByOrder(tx, orderId);
  if (held <= 0) return 0;
  const [card] = await tx
    .update(giftCards)
    .set({ balanceCents: sql`${giftCards.balanceCents} + ${held}`, updatedAt: new Date() })
    .where(eq(giftCards.code, order.giftCardCode))
    .returning({ id: giftCards.id });
  await tx
    .insert(giftCardMoves)
    .values({
      giftCardId: card!.id,
      type: 'vrijgave',
      amountCents: held,
      orderId,
      actor: 'systeem',
      reason: `Bestelling ${order.number}: ${order.status}`,
    });
  return held;
}

/**
 * Called by changeStatus() in the SAME transaction as the status change, so card and order can never disagree.
 * `ok: false`: the order is paid but the card no longer has the amount (a human must look at it).
 */
export async function syncGiftCardWithOrder(
  tx: Tx,
  order: GiftOrder & Pick<Order, 'status'>,
): Promise<{ ok: boolean; releasedCents: number }> {
  if (!order.giftCardCode) return { ok: true, releasedCents: 0 };
  if (order.status === 'wacht_op_betaling') await reserveGiftCard(tx, order);
  if (order.status === 'betaald') {
    try {
      await reserveGiftCard(tx, order, { paid: true });
    } catch (e) {
      if (e instanceof GiftCardError) return { ok: false, releasedCents: 0 };
      throw e;
    }
  }
  return { ok: true, releasedCents: RELEASE.includes(order.status) ? await releaseGiftCard(tx, order.id) : 0 };
}

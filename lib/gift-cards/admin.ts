import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { emailLog, giftCardMoves, giftCards, orders, type GiftCard } from '@/db/schema';

/** Gift cards in /beheer (phase 18). The caller checks admin access first. */

export async function listGiftCards(limit = 500): Promise<GiftCard[]> {
  return (await getDb()).select().from(giftCards).orderBy(desc(giftCards.createdAt)).limit(limit);
}

export async function giftCardDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const db = await getDb();
  const [card] = await db.select().from(giftCards).where(eq(giftCards.id, id));
  if (!card) return null;
  const [moves, mails] = await Promise.all([
    db
      .select({ move: giftCardMoves, orderNumber: orders.number })
      .from(giftCardMoves)
      .leftJoin(orders, eq(orders.id, giftCardMoves.orderId))
      .where(eq(giftCardMoves.giftCardId, id))
      .orderBy(asc(giftCardMoves.createdAt)),
    db
      .select({
        id: emailLog.id,
        type: emailLog.type,
        recipient: emailLog.recipient,
        status: emailLog.status,
        error: emailLog.error,
        createdAt: emailLog.createdAt,
      })
      .from(emailLog)
      .where(eq(emailLog.giftCardId, id))
      .orderBy(asc(emailLog.createdAt)),
  ]);
  return { card, moves, mails };
}

/** Switches a paid card off. A payment that already runs with this card can still be completed. */
export async function disableGiftCard(id: string): Promise<boolean> {
  const rows = await (
    await getDb()
  )
    .update(giftCards)
    .set({ disabledAt: new Date(), updatedAt: new Date() })
    .where(and(eq(giftCards.id, id), isNotNull(giftCards.code), isNull(giftCards.disabledAt)))
    .returning({ id: giftCards.id });
  return rows.length === 1;
}

/** Corrects the address, for example after a typing mistake of the buyer. Sends nothing. */
export async function setGiftCardRecipient(id: string, recipientEmail: string): Promise<boolean> {
  const rows = await (
    await getDb()
  )
    .update(giftCards)
    .set({ recipientEmail, updatedAt: new Date() })
    .where(and(eq(giftCards.id, id), eq(giftCards.sendTo, 'ontvanger')))
    .returning({ id: giftCards.id });
  return rows.length === 1;
}

/** "12,50" → 1250, "-5" → -500; null when it is not an amount. */
export function parseCorrection(text: string): number | null {
  const m = text.trim().match(/^([+-]?)(\d{1,5})(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0') || 0);
  return m[1] === '-' ? -cents : cents;
}

/** Adds to or takes from the balance, with a reason. Returns false when the balance would go below zero or the card is not paid. */
export async function correctGiftCard(id: string, cents: number, reason: string, actor: string): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(giftCards)
      .set({ balanceCents: sql`${giftCards.balanceCents} + ${cents}`, updatedAt: new Date() })
      .where(and(eq(giftCards.id, id), isNotNull(giftCards.code), sql`${giftCards.balanceCents} + ${cents} >= 0`))
      .returning({ id: giftCards.id });
    if (!rows.length) return false;
    await tx.insert(giftCardMoves).values({ giftCardId: id, type: 'correctie', amountCents: cents, actor, reason });
    return true;
  });
}

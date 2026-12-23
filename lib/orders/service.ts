import { and, eq, sql } from 'drizzle-orm';
import { getDb, type Db } from '@/db/client';
import { orderCounters, orderEvents, orders, printJobs, type Order } from '@/db/schema';
import { syncGiftCardWithOrder } from '@/lib/gift-cards/ledger';
import { formatEuro } from '@/lib/pricing';
import { syncCodeWithOrder } from './discount';
import { MOLLIE_ACTOR, assertTransition, type Actor, type OrderStatus } from './status';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type DbOrTx = Db | Tx;

/** Year of a date in Belgian time. */
export function brusselsYear(d: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Brussels', year: 'numeric' }).format(d));
}

export function formatOrderNumber(year: number, n: number): string {
  return `TP-${year}-${String(n).padStart(5, '0')}`;
}

/** Atomic: TP-2026-00001, TP-2026-00002, ... per year. */
export async function nextOrderNumber(db: DbOrTx, now: Date = new Date()): Promise<string> {
  const year = brusselsYear(now);
  const [row] = await db
    .insert(orderCounters)
    .values({ year, last: 1 })
    .onConflictDoUpdate({ target: orderCounters.year, set: { last: sql`${orderCounters.last} + 1` } })
    .returning();
  return formatOrderNumber(year, row!.last);
}

export interface EventInput {
  orderId: string;
  type: 'status' | 'betaling' | 'mail' | 'drukker' | 'printbestand' | 'notitie' | 'actie';
  actor: string;
  fromStatus?: OrderStatus | null;
  toStatus?: OrderStatus | null;
  reason?: string | null;
  data?: unknown;
}

export async function logEvent(db: DbOrTx, e: EventInput) {
  await db.insert(orderEvents).values({
    orderId: e.orderId,
    type: e.type,
    actor: e.actor,
    fromStatus: e.fromStatus ?? null,
    toStatus: e.toStatus ?? null,
    reason: e.reason ?? null,
    data: e.data ?? null,
  });
}

export interface ChangeResult {
  changed: boolean;
  order: Order;
  from: OrderStatus;
}

/** print_jobs.status while an order is being placed at a printer without drafts (lib/print/service.ts). */
export const PLACING = 'bezig';

export class OrderBusyError extends Error {
  constructor() {
    super('Deze bestelling wordt net naar de drukker gestuurd. Wacht even en herlaad de pagina.');
    this.name = 'OrderBusyError';
  }
}

/** Only reliable inside a transaction that locked the order row. */
export async function isBeingPlaced(tx: Pick<Db, 'select'>, orderId: string): Promise<boolean> {
  const rows = await tx.select({ id: printJobs.id }).from(printJobs).where(and(eq(printJobs.orderId, orderId), eq(printJobs.status, PLACING))).limit(1);
  return rows.length > 0;
}

/**
 * The only way to change an order status. Locks the row, checks the transition rules,
 * writes the new status and a timeline event in one transaction.
 * Setting the status it already has is a no-op (idempotent), never an error.
 */
export async function changeStatus(
  orderId: string,
  to: OrderStatus,
  actor: Actor,
  opts: { actorLabel?: string; reason?: string | null; data?: unknown; expectFrom?: OrderStatus[] } = {},
): Promise<ChangeResult> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
    if (!current) throw new Error('Bestelling niet gevonden');
    const from = current.status;
    if (from === to) return { changed: false, order: current, from };
    if (opts.expectFrom && !opts.expectFrom.includes(from)) return { changed: false, order: current, from };
    assertTransition(from, to, actor);
    // While the order is being placed at the printer nobody may cancel or change it: the claim uses the same row lock.
    if (from === 'wacht_op_bevestiging' && actor !== 'print' && (await isBeingPlaced(tx, orderId))) throw new OrderBusyError();
    const [updated] = await tx
      .update(orders)
      .set({ status: to, updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, from)))
      .returning();
    await logEvent(tx, {
      orderId,
      type: 'status',
      actor: opts.actorLabel ?? actorLabel(actor),
      fromStatus: from,
      toStatus: to,
      reason: opts.reason ?? null,
      data: opts.data,
    });
    if (!(await syncCodeWithOrder(tx, updated!)))
      await logEvent(tx, {
        orderId,
        type: 'betaling',
        actor: 'systeem',
        reason: `Betaald met kortingscode ${updated!.discountCode}, maar die hoorde niet meer bij deze bestelling: nakijken of ze twee keer gebruikt is.`,
      });
    const gift = await syncGiftCardWithOrder(tx, updated!);
    // Without Mollie the card is the only proof of payment: no full cover, no `betaald` (this rolls everything back).
    if (actor === 'giftcard' && (!gift.ok || !updated!.giftCardCode || updated!.totalCents !== 0)) throw new Error('De cadeaubon dekt deze bestelling niet.');
    if (!gift.ok)
      await logEvent(tx, {
        orderId,
        type: 'betaling',
        actor: 'systeem',
        reason: `Betaald, maar cadeaubon ${updated!.giftCardCode} heeft te weinig saldo voor ${formatEuro(updated!.giftCardCents)}: nakijken in Beheer → Cadeaubonnen.`,
      });
    if (gift.releasedCents)
      await logEvent(tx, { orderId, type: 'betaling', actor: 'systeem', reason: `${formatEuro(gift.releasedCents)} teruggezet op cadeaubon ${updated!.giftCardCode}` });
    return { changed: true, order: updated!, from };
  });
}

export function actorLabel(actor: Actor): string {
  return { mollie: MOLLIE_ACTOR, system: 'systeem', print: 'drukker', admin: 'beheer', customer: 'klant', giftcard: 'cadeaubon' }[actor];
}

export async function getOrder(id: string): Promise<Order | null> {
  const db = await getDb();
  const [o] = await db.select().from(orders).where(eq(orders.id, id));
  return o ?? null;
}

export async function getOrderByNumber(number: string): Promise<Order | null> {
  const db = await getDb();
  const [o] = await db.select().from(orders).where(eq(orders.number, number));
  return o ?? null;
}

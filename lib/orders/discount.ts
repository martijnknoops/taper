import { randomInt } from 'node:crypto';
import { and, desc, eq, exists, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { getDb, type Db } from '@/db/client';
import { discountCodes, orders, type DiscountCode, type Order } from '@/db/schema';
import { CODE_ALPHABET, DISCOUNT_MESSAGES, normalizeCode, productProblem, type DiscountReason, type DiscountRule } from '@/lib/discount';
import type { ProductChoice } from '@/lib/pricing';
import { rateLimit, refundRateLimit } from '@/lib/security/rate-limit';
import type { OrderStatus } from './status';

/**
 * Discount codes in the database (phase 16). One code = one tester = one paid order.
 * Life of a code: unused → in use (order_id set, payment started) → used (used_at set by the Mollie webhook), or back to
 * unused when the payment fails, expires or is cancelled. The label (first name of the tester) never leaves /beheer.
 */
type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

export class DiscountError extends Error {
  constructor(public reason: DiscountReason) {
    super(DISCOUNT_MESSAGES[reason]);
    this.name = 'DiscountError';
  }
}

/** Today in Belgium as YYYY-MM-DD. A code works up to and including its last day. */
export function brusselsDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export type CodeStatus = 'ongebruikt' | 'in_gebruik' | 'gebruikt' | 'verlopen' | 'uitgeschakeld';
export const CODE_STATUS_LABELS: Record<CodeStatus, string> = {
  ongebruikt: 'Ongebruikt',
  in_gebruik: 'In gebruik',
  gebruikt: 'Gebruikt',
  verlopen: 'Verlopen',
  uitgeschakeld: 'Uitgeschakeld',
};

export function codeStatus(c: Pick<DiscountCode, 'usedAt' | 'disabledAt' | 'orderId' | 'expiresOn'>, now: Date = new Date()): CodeStatus {
  if (c.usedAt) return 'gebruikt';
  if (c.disabledAt) return 'uitgeschakeld';
  if (c.orderId) return 'in_gebruik';
  return c.expiresOn < brusselsDate(now) ? 'verlopen' : 'ongebruikt';
}

const REASON: Record<Exclude<CodeStatus, 'ongebruikt'>, DiscountReason> = { in_gebruik: 'in_gebruik', gebruikt: 'gebruikt', verlopen: 'verlopen', uitgeschakeld: 'uitgeschakeld' };

/** The code with its rule, also when it can no longer be used; null when it does not exist. */
export async function findCode(input: string, db?: DbOrTx): Promise<DiscountCode | null> {
  const code = normalizeCode(input);
  if (!code) return null;
  const [row] = await (db ?? (await getDb())).select().from(discountCodes).where(eq(discountCodes.code, code));
  return row ?? null;
}

function rowProblem(row: DiscountCode | null): DiscountReason | null {
  if (!row) return 'onbekend';
  const s = codeStatus(row);
  return s === 'ongebruikt' ? null : REASON[s];
}

/** Why this code cannot be used now, or null when it can. Reserves nothing. */
export async function codeProblem(input: string, db?: DbOrTx): Promise<DiscountReason | null> {
  return rowProblem(await findCode(input, db));
}

/** Limit on wrong codes per visitor, shared with the gift cards (lib/gift-cards/ledger.ts). */
export const CODE_BUCKET = 'kortingscode';
export const MAX_WRONG_PER_HOUR = 10;
export const TOO_MANY_WRONG = 'Te veel foute codes. Probeer het over een uur opnieuw, of bestel zonder code.';
/** A wrong guess. A valid code for the other frame choice, or one that still waits for a payment, is not a guess. */
const WRONG: DiscountReason[] = ['onbekend', 'verlopen', 'gebruikt', 'uitgeschakeld'];

export type CodeCheck = { ok: true; code: string; rule: DiscountRule } | { ok: false; message: string; reason?: DiscountReason };

/**
 * Check for visitors, with a limit on wrong codes per visitor (`subject` = IP address, stored as a hash only).
 * Returns the rule of the code when it works for this poster, else the message to show. Every check by a visitor goes through here.
 */
export async function checkCodeForVisitor(input: string, frame: ProductChoice['frame'], subject: string): Promise<CodeCheck> {
  if (!(await rateLimit(CODE_BUCKET, subject, MAX_WRONG_PER_HOUR, 3600)).ok) return { ok: false, message: TOO_MANY_WRONG };
  const row = await findCode(input);
  const problem = rowProblem(row);
  if (!problem || !WRONG.includes(problem)) await refundRateLimit(CODE_BUCKET, subject, 3600);
  const reason = problem ?? productProblem({ frame }, row!);
  if (reason) return { ok: false, message: DISCOUNT_MESSAGES[reason], reason };
  const { code, kind, amountCents, appliesTo } = row!;
  return { ok: true, code, rule: { kind, amountCents, appliesTo } };
}

/**
 * Ties the code to this order. One conditional UPDATE, so of two attempts at the same moment only one gets the code.
 * Again for the same order is fine (no change). Throws DiscountError when the code is not available.
 */
export async function reserveCode(db: DbOrTx, code: string, orderId: string): Promise<void> {
  const won = await db
    .update(discountCodes)
    .set({ orderId })
    .where(
      and(
        eq(discountCodes.code, code),
        isNull(discountCodes.usedAt),
        isNull(discountCodes.disabledAt),
        gte(discountCodes.expiresOn, brusselsDate()),
        or(isNull(discountCodes.orderId), eq(discountCodes.orderId, orderId)),
      ),
    )
    .returning({ id: discountCodes.id });
  if (!won.length) throw new DiscountError((await codeProblem(code, db)) ?? 'in_gebruik');
}

/** Statuses in which an order has no running payment and was never paid: then it may not hold a code. */
const NOT_PAYING: OrderStatus[] = ['concept', 'betaling_mislukt', 'verlopen', 'geannuleerd'];

/** Makes the code free again. Never a used code, and never while the payment of the order is still running. */
export async function releaseCode(db: DbOrTx, orderId: string): Promise<void> {
  await db
    .update(discountCodes)
    .set({ orderId: null })
    .where(
      and(
        eq(discountCodes.orderId, orderId),
        isNull(discountCodes.usedAt),
        exists(
          db
            .select({ one: sql`1` })
            .from(orders)
            .where(and(eq(orders.id, orderId), inArray(orders.status, NOT_PAYING))),
        ),
      ),
    );
}

/**
 * Called by changeStatus() in the SAME transaction as the status change, so code and order can never disagree.
 * Returns false when a paid order no longer held its code (a human must look at it).
 */
export async function syncCodeWithOrder(tx: DbOrTx, order: Pick<Order, 'id' | 'discountCode' | 'status'>): Promise<boolean> {
  if (!order.discountCode) return true;
  if (order.status === 'betaald') {
    const used = await tx
      .update(discountCodes)
      .set({ usedAt: new Date() })
      .where(and(eq(discountCodes.code, order.discountCode), eq(discountCodes.orderId, order.id), isNull(discountCodes.usedAt)))
      .returning({ id: discountCodes.id });
    return used.length === 1;
  }
  if (NOT_PAYING.includes(order.status)) await releaseCode(tx, order.id);
  return true;
}

// ---------- /beheer ----------

/** "TAPER-7KQ4-M9XD", or "TAPER-BON-7KQ4-M9XD" for a gift card. */
export function randomCode(prefix = 'TAPER'): string {
  const part = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  return `${prefix}-${part()}-${part()}`;
}

export async function createCode(label: string, expiresOn: string, createdBy: string, rule: DiscountRule): Promise<DiscountCode> {
  const db = await getDb();
  const [row] = await db.insert(discountCodes).values({ code: randomCode(), label, expiresOn, createdBy, ...rule }).returning();
  return row!;
}

/** Returns false for a code that is already used or disabled. A payment that is already running can still be completed. */
export async function disableCode(id: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(discountCodes)
    .set({ disabledAt: new Date() })
    .where(and(eq(discountCodes.id, id), isNull(discountCodes.usedAt), isNull(discountCodes.disabledAt)))
    .returning({ id: discountCodes.id });
  return rows.length === 1;
}

export async function listCodes() {
  const db = await getDb();
  return db
    .select({ code: discountCodes, orderNumber: orders.number })
    .from(discountCodes)
    .leftJoin(orders, eq(orders.id, discountCodes.orderId))
    .orderBy(desc(discountCodes.createdAt));
}

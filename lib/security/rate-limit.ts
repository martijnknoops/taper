import { and, eq, sql } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { rateLimits } from '@/db/schema';
import { hashKey } from './tokens';

const windowStartNow = (windowSeconds: number) => new Date(Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000);

/**
 * Fixed-window rate limit stored in the database (works across serverless instances).
 * `subject` is e.g. an IP address; only a salted hash is stored.
 */
export async function rateLimit(bucket: string, subject: string, max: number, windowSeconds: number): Promise<{ ok: boolean; remaining: number }> {
  assertWinkel();
  const db = await getDb();
  const windowStart = windowStartNow(windowSeconds);
  const key = `${bucket}:${hashKey(subject)}`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
    .returning();
  const count = row?.count ?? 1;
  return { ok: count <= max, remaining: Math.max(0, max - count) };
}

/** Gives one attempt back. For limits on WRONG attempts: count first, refund when the attempt was right. */
export async function refundRateLimit(bucket: string, subject: string, windowSeconds: number): Promise<void> {
  const db = await getDb();
  await db
    .update(rateLimits)
    .set({ count: sql`greatest(${rateLimits.count} - 1, 0)` })
    .where(and(eq(rateLimits.key, `${bucket}:${hashKey(subject)}`), eq(rateLimits.windowStart, windowStartNow(windowSeconds))));
}

import { sql } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { rateLimits } from '@/db/schema';
import { hashKey } from './tokens';

/**
 * Fixed-window rate limit stored in the database (works across serverless instances).
 * `subject` is e.g. an IP address; only a salted hash is stored.
 */
export async function rateLimit(bucket: string, subject: string, max: number, windowSeconds: number): Promise<{ ok: boolean; remaining: number }> {
  assertWinkel();
  const db = await getDb();
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / (windowSeconds * 1000)) * windowSeconds * 1000);
  const key = `${bucket}:${hashKey(subject)}`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
    .returning();
  const count = row?.count ?? 1;
  return { ok: count <= max, remaining: Math.max(0, max - count) };
}

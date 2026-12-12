import { desc, gte, sql } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { pageViews } from '@/db/schema';
import { env } from '@/lib/env';

/**
 * Privacy-friendly analytics without cookies and without any external service.
 * We only store: a day, a page path and a counter. No IP address, no user agent, no identifier, no referrer.
 * Off unless ANALYTICS_MODE=live.
 */
export const TRACKED_PATHS = ['/', '/maak', '/zone-2', '/cadeau', '/wedstrijden', '/over', '/vragen', '/bestellen', '/voorwaarden', '/privacy', '/cookies', '/verzending-en-retour'] as const;

export function analyticsEnabled(): boolean {
  return env().modes.analytics === 'live';
}

/** Only known public pages are counted; everything else (admin, order pages with tokens, …) is ignored. */
export function normalisePath(raw: string): string | null {
  const path = raw.split(/[?#]/)[0]!.replace(/\/+$/, '') || '/';
  return (TRACKED_PATHS as readonly string[]).includes(path) ? path : null;
}

export async function recordPageView(raw: string): Promise<boolean> {
  assertWinkel();
  if (!analyticsEnabled()) return false;
  const path = normalisePath(raw);
  if (!path) return false;
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
  const db = await getDb();
  await db
    .insert(pageViews)
    .values({ day, path, count: 1 })
    .onConflictDoUpdate({ target: [pageViews.day, pageViews.path], set: { count: sql`${pageViews.count} + 1` } });
  return true;
}

export async function recentPageViews(days = 30) {
  const db = await getDb();
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  return db
    .select({ path: pageViews.path, total: sql<number>`sum(${pageViews.count})::int` })
    .from(pageViews)
    .where(gte(pageViews.day, since))
    .groupBy(pageViews.path)
    .orderBy(desc(sql`sum(${pageViews.count})`));
}

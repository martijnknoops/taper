import { env } from '@/lib/env';
import { checkPrintumoOrders } from '@/lib/print/service';
import { safeEqual } from '@/lib/security/tokens';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';

export const dynamic = 'force-dynamic';

/**
 * Daily task (vercel.json): fetches the status of the open orders at Printumo, because Printumo tries a webhook only once.
 * Vercel runs scheduled tasks only on production. Without a Printumo key this does nothing. After switching back to Gelato it
 * keeps following the orders that are still at Printumo.
 * Same CRON_SECRET and rules as app/api/cron/cadeaubonnen. Running twice is harmless.
 * Docs: https://vercel.com/docs/cron-jobs/manage-cron-jobs
 */
export async function GET(req: Request) {
  if (isEtalage()) return etalageNotFound();
  const secret = env().CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Geen toegang', { status: 401 });
  const result = await checkPrintumoOrders('dagelijkse controle');
  if (result.failed || result.skipped) console.error(`[printumo] ${result.failed} status(sen) niet opgehaald, ${result.skipped} overgeslagen`);
  return Response.json(result);
}

import { env } from '@/lib/env';
import { sendDueGiftCards } from '@/lib/gift-cards/mails';
import { safeEqual } from '@/lib/security/tokens';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';

export const dynamic = 'force-dynamic';

/**
 * Daily task (vercel.json): mails the gift cards whose day has come. On the Hobby plan a task runs at most once a day, at
 * some moment within the chosen hour, only on production, without a retry, and sometimes twice. So it always takes
 * everything that is still open, and every mail goes out at most once (lib/gift-cards/mails.ts).
 * Vercel sends CRON_SECRET in the Authorization header; without that variable the task always refuses.
 * Docs: https://vercel.com/docs/cron-jobs/manage-cron-jobs , https://vercel.com/docs/cron-jobs/usage-and-pricing
 */
export async function GET(req: Request) {
  if (isEtalage()) return etalageNotFound();
  const secret = env().CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`))
    return new Response('Geen toegang', { status: 401 });
  const result = await sendDueGiftCards();
  if (result.failed)
    console.error(`[cadeaubon] ${result.failed} geplande mail(s) niet verstuurd: zie Beheer → Cadeaubonnen`);
  return Response.json(result);
}

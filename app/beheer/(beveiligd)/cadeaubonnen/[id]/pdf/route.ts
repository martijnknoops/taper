import { NotAuthorizedError, assertAdmin } from '@/lib/admin/auth';
import { siteUrl } from '@/lib/email/send';
import { giftCardDetail } from '@/lib/gift-cards/admin';
import { isPaidCard } from '@/lib/gift-cards/mails';
import { renderGiftCardPdf } from '@/lib/gift-cards/pdf';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';

/** The same PDF as in the mail. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (isEtalage()) return etalageNotFound();
  try {
    await assertAdmin();
  } catch (e) {
    if (e instanceof NotAuthorizedError) return new Response('Geen toegang', { status: 401 });
    throw e;
  }
  const card = (await giftCardDetail((await params).id))?.card;
  if (!card || !isPaidCard(card)) return new Response('Niet gevonden', { status: 404 });
  const pdf = await renderGiftCardPdf(card, siteUrl());
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="cadeaubon-taper.pdf"',
      'Cache-Control': 'private, no-store',
    },
  });
}

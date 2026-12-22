'use server';

import { redirect } from 'next/navigation';
import {
  GiftCardsClosedError,
  createGiftCard,
  findGiftCardForBuyer,
  startGiftCardPayment,
} from '@/lib/gift-cards/purchase';
import { PaymentStartError } from '@/lib/orders/checkout';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';
import { OrderStopError } from '@/lib/settings/service';
import { assertWinkel } from '@/lib/site-mode';

export type BuyGiftCardResult =
  { ok: true; checkoutUrl: string } | { ok: false; message: string; errors?: Record<string, string> };

/** The form on /cadeau: stores the purchase and starts the payment. */
export async function buyGiftCardAction(input: unknown): Promise<BuyGiftCardResult> {
  assertWinkel();
  if (!(await rateLimit('cadeaubon', await clientIp(), 20, 3600)).ok)
    return { ok: false, message: 'Te veel pogingen. Probeer het over een uur opnieuw.' };
  try {
    const res = await createGiftCard(input);
    if (!res.ok) return { ok: false, message: 'Kijk de gemarkeerde velden even na.', errors: res.errors };
    return { ok: true, checkoutUrl: (await startGiftCardPayment(res.card.id)).checkoutUrl };
  } catch (e) {
    if (e instanceof OrderStopError || e instanceof PaymentStartError || e instanceof GiftCardsClosedError)
      return { ok: false, message: e.message };
    console.error('[cadeaubon] betaling starten mislukt', e instanceof Error ? e.message : e);
    return { ok: false, message: 'De betaling kon niet gestart worden. Probeer het zo meteen opnieuw.' };
  }
}

/** "Opnieuw betalen" on /cadeaubon/<id>. */
export async function retryGiftCardPaymentAction(form: FormData): Promise<void> {
  assertWinkel();
  const card = await findGiftCardForBuyer(String(form.get('id') ?? ''), String(form.get('token') ?? ''));
  if (!card) redirect('/cadeau');
  let url: string;
  try {
    url = (await startGiftCardPayment(card.id)).checkoutUrl;
  } catch (e) {
    if (!(e instanceof OrderStopError || e instanceof PaymentStartError))
      console.error('[cadeaubon] opnieuw betalen mislukt', e instanceof Error ? e.message : e);
    redirect(`/cadeaubon/${card.id}?fout=1`);
  }
  redirect(url);
}

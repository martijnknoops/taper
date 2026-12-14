'use server';

import { redirect } from 'next/navigation';
import { assertWinkel } from '@/lib/site-mode';
import { checkoutSchema } from '@/lib/orders/validation';
import { PaymentStartError, createOrder, findOrderForCustomer, startPayment } from '@/lib/orders/checkout';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';
import { OrderStopError } from '@/lib/settings/service';
import { NotForSaleError } from '@/lib/pricing';

export type CheckoutResult = { ok: true; checkoutUrl: string } | { ok: false; message: string; errors?: Record<string, string>; orderStop?: boolean };

export async function createOrderAction(input: unknown): Promise<CheckoutResult> {
  assertWinkel();
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[i.path.join('.')] ??= i.message;
    const designProblem = Object.keys(errors).some((k) => k.startsWith('design'));
    return { ok: false, message: designProblem ? 'Je ontwerp is niet volledig. Ga terug naar de editor en probeer opnieuw.' : 'Kijk de gemarkeerde velden even na.', errors };
  }
  const rl = await rateLimit('bestellen', await clientIp(), 20, 3600);
  if (!rl.ok) return { ok: false, message: 'Te veel pogingen. Probeer het over een uur opnieuw.' };
  let order;
  try {
    order = await createOrder(parsed.data);
  } catch (e) {
    if (e instanceof OrderStopError) return { ok: false, message: e.message, orderStop: true };
    if (e instanceof NotForSaleError) return { ok: false, message: e.message };
    if (e instanceof PaymentStartError) return { ok: false, message: e.message };
    throw e;
  }
  try {
    const { checkoutUrl } = await startPayment(order.id);
    return { ok: true, checkoutUrl };
  } catch (e) {
    console.error('[bestellen] betaling starten mislukt', e instanceof Error ? e.message : e);
    if (e instanceof OrderStopError) return { ok: false, message: e.message, orderStop: true };
    return { ok: false, message: e instanceof PaymentStartError ? e.message : 'De betaling kon niet gestart worden. Probeer het zo meteen opnieuw.' };
  }
}

/** "Opnieuw betalen" from the order page or the payment-failed mail. */
export async function retryPaymentAction(form: FormData): Promise<void> {
  assertWinkel();
  const order = await findOrderForCustomer(String(form.get('number') ?? ''), String(form.get('token') ?? ''));
  if (!order) redirect('/');
  let url: string;
  try {
    url = (await startPayment(order.id)).checkoutUrl;
  } catch (e) {
    const reason = e instanceof OrderStopError ? 'bestelstop' : '1';
    // The access cookie was set when the customer opened the order page, so the code does not need to be in the URL again.
    redirect(`/bestelling/${order.number}?fout=${reason}`);
  }
  redirect(url);
}

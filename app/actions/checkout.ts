'use server';

import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { assertWinkel } from '@/lib/site-mode';
import { FIT_ISSUE, checkoutSchema } from '@/lib/orders/validation';
import { PaymentStartError, createOrder, findOrderForCustomer, startPayment } from '@/lib/orders/checkout';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';
import { OrderStopError } from '@/lib/settings/service';
import { FRAMES, NotForSaleError, type Frame } from '@/lib/pricing';
import type { DiscountReason, DiscountRule } from '@/lib/discount';
import { looksLikeGiftCode } from '@/lib/gift-card';
import { GiftCardError, checkGiftCardForVisitor } from '@/lib/gift-cards/ledger';
import { runAfterPaid } from '@/lib/orders/pipeline';
import { DiscountError, checkCodeForVisitor } from '@/lib/orders/discount';

export type CheckoutResult =
  | { ok: true; checkoutUrl: string }
  /** `discount`: the discount code or gift card was refused; nothing was ordered. */
  | { ok: false; message: string; errors?: Record<string, string>; orderStop?: boolean; discount?: boolean };

/** A code that works: a discount code with its rule, or a gift card with its balance. Only for showing the price. */
export type AppliedCode = { kind: 'korting'; code: string; rule: DiscountRule } | { kind: 'cadeaubon'; code: string; balanceCents: number; expiresOn: string };

/** "Toepassen" at checkout, for discount codes and gift cards. Only a check: createOrder() is what reserves it. */
export async function checkCodeAction(input: unknown, frame: unknown): Promise<{ ok: true; applied: AppliedCode } | { ok: false; message: string; reason?: DiscountReason }> {
  assertWinkel();
  const text = typeof input === 'string' ? input : '';
  if (looksLikeGiftCode(text)) {
    const card = await checkGiftCardForVisitor(text, await clientIp());
    return card.ok ? { ok: true, applied: { kind: 'cadeaubon', code: card.code, balanceCents: card.balanceCents, expiresOn: card.expiresOn } } : card;
  }
  // An unknown frame from a tampered request counts as "with frame". This is only a check: the order itself is validated.
  const res = await checkCodeForVisitor(text, typeof frame === 'string' && frame in FRAMES ? (frame as Frame) : 'zwart', await clientIp());
  return res.ok ? { ok: true, applied: { kind: 'korting', code: res.code, rule: res.rule } } : res;
}

export async function createOrderAction(input: unknown): Promise<CheckoutResult> {
  assertWinkel();
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[i.path.join('.')] ??= i.message;
    const tooMuch = errors[`design.${FIT_ISSUE}`];
    if (tooMuch) return { ok: false, message: `${tooMuch} Dat doe je in de editor.`, errors };
    const designProblem = Object.keys(errors).some((k) => k.startsWith('design'));
    return { ok: false, message: designProblem ? 'Je ontwerp is niet volledig. Ga terug naar de editor en probeer opnieuw.' : 'Kijk de gemarkeerde velden even na.', errors };
  }
  const ip = await clientIp();
  const rl = await rateLimit('bestellen', ip, 20, 3600);
  if (!rl.ok) return { ok: false, message: 'Te veel pogingen. Probeer het over een uur opnieuw.' };
  if (parsed.data.discountCode) {
    const { discountCode, design } = parsed.data;
    const check = looksLikeGiftCode(discountCode) ? await checkGiftCardForVisitor(discountCode, ip) : await checkCodeForVisitor(discountCode, design.product.frame, ip);
    if (!check.ok) return { ok: false, message: check.message, discount: true };
  }
  let order;
  try {
    order = await createOrder(parsed.data);
  } catch (e) {
    if (e instanceof OrderStopError) return { ok: false, message: e.message, orderStop: true };
    if (e instanceof NotForSaleError) return { ok: false, message: e.message };
    if (e instanceof PaymentStartError) return { ok: false, message: e.message };
    // Someone else (or another tab) took the code between the check and the order.
    if (e instanceof DiscountError || e instanceof GiftCardError) return { ok: false, message: e.message, discount: true };
    throw e;
  }
  try {
    const { checkoutUrl, paid } = await startPayment(order.id);
    // Paid completely with a gift card: no Mollie webhook will come, so the print file and the draft order start here.
    if (paid) after(() => runAfterPaid(order.id));
    return { ok: true, checkoutUrl };
  } catch (e) {
    console.error('[bestellen] betaling starten mislukt', e instanceof Error ? e.message : e);
    if (e instanceof OrderStopError) return { ok: false, message: e.message, orderStop: true };
    if (e instanceof DiscountError || e instanceof GiftCardError) return { ok: false, message: e.message, discount: true };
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
    const reason = e instanceof OrderStopError ? 'bestelstop' : e instanceof DiscountError ? `korting-${e.reason}` : e instanceof GiftCardError ? `cadeaubon-${e.reason}` : '1';
    // The access cookie was set when the customer opened the order page, so the code does not need to be in the URL again.
    redirect(`/bestelling/${order.number}?fout=${reason}`);
  }
  redirect(url);
}

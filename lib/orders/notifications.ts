import { createElement } from 'react';
import type { Order } from '@/db/schema';
import { env } from '@/lib/env';
import { sendEmail, siteUrl } from '@/lib/email/send';
import { InternalNewOrder, InternalPrinterError, OrderConfirmation, PaymentCanceled, PaymentFailed, Shipped } from '@/emails/OrderMails';
import { adminOrderUrl, orderMailData } from './mail-data';
import type { Actor, OrderStatus } from './status';

export type PaymentProblem = 'betaling_mislukt' | 'betaling_verlopen' | 'betaling_geannuleerd';

/**
 * Mails that follow a status change. The key is always order + mail type (unique in email_log), so an order gets every
 * mail at most once: also after a second webhook, a double click or a second failed attempt. Only "opnieuw versturen"
 * in /beheer uses another key.
 */
export async function notifyStatusChange(order: Order, to: OrderStatus, ctx: { by?: Actor; actor?: string } = {}) {
  if (to === 'betaald') {
    await sendOrderConfirmation(order, ctx.actor);
    await sendInternalNewOrder(order);
  } else if (to === 'betaling_mislukt') {
    await sendPaymentProblem(order, 'betaling_mislukt', ctx.actor);
  } else if (to === 'verlopen') {
    await sendPaymentProblem(order, 'betaling_verlopen', ctx.actor);
  } else if (to === 'geannuleerd' && ctx.by === 'mollie') {
    // Only when the customer stopped the payment; a cancellation in /beheer sends nothing (as before).
    await sendPaymentProblem(order, 'betaling_geannuleerd', ctx.actor);
  } else if (to === 'verzonden') {
    await sendShipped(order, ctx.actor);
  }
}

export async function sendOrderConfirmation(order: Order, actor?: string, resendKey?: string) {
  const d = await orderMailData(order);
  return sendEmail({
    type: 'bestelbevestiging',
    to: order.email,
    subject: `Bedankt voor je bestelling ${order.number}`,
    idempotencyKey: resendKey ?? `order:${order.id}:bestelbevestiging`,
    orderId: order.id,
    actor,
    element: createElement(OrderConfirmation, { d }),
  });
}

const PAYMENT_PROBLEM_SUBJECT: Record<PaymentProblem, (number: string) => string> = {
  betaling_mislukt: (nr) => `Je betaling voor ${nr} is niet gelukt`,
  betaling_verlopen: (nr) => `Je betaling voor ${nr} is verlopen`,
  betaling_geannuleerd: (nr) => `Je bestelling ${nr} is geannuleerd`,
};

export async function sendPaymentProblem(order: Order, type: PaymentProblem, actor?: string, resendKey?: string) {
  const d = await orderMailData(order);
  return sendEmail({
    type,
    to: order.email,
    subject: PAYMENT_PROBLEM_SUBJECT[type](order.number),
    idempotencyKey: resendKey ?? `order:${order.id}:${type}`,
    orderId: order.id,
    actor,
    element: type === 'betaling_geannuleerd' ? createElement(PaymentCanceled, { d }) : createElement(PaymentFailed, { d, expired: type === 'betaling_verlopen' }),
  });
}

export async function sendShipped(order: Order, actor?: string, resendKey?: string) {
  const d = await orderMailData(order);
  return sendEmail({
    type: 'verzonden',
    to: order.email,
    subject: `Je poster ${order.number} is onderweg`,
    idempotencyKey: resendKey ?? `order:${order.id}:verzonden`,
    orderId: order.id,
    actor,
    element: createElement(Shipped, { d, trackingUrl: order.trackingUrl }),
  });
}

export async function sendInternalNewOrder(order: Order) {
  const to = env().ADMIN_NOTIFY_EMAIL;
  if (!to) return;
  const d = await orderMailData(order);
  return sendEmail({
    type: 'intern_nieuwe_bestelling',
    to,
    subject: `Nieuwe betaalde bestelling ${order.number}`,
    idempotencyKey: `order:${order.id}:intern_nieuwe_bestelling`,
    orderId: order.id,
    element: createElement(InternalNewOrder, { d, adminUrl: adminOrderUrl(order), email: order.email }),
  });
}

export async function sendInternalPrinterError(order: Order, error: string, callId: string) {
  const to = env().ADMIN_NOTIFY_EMAIL;
  if (!to) return;
  return sendEmail({
    type: 'intern_drukker_fout',
    to,
    subject: `Probleem bij de drukker: ${order.number}`,
    idempotencyKey: `order:${order.id}:intern_drukker_fout:${callId}`,
    orderId: order.id,
    element: createElement(InternalPrinterError, { siteUrl: siteUrl(), number: order.number, error, adminUrl: adminOrderUrl(order) }),
  });
}

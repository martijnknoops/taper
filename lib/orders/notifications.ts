import { createElement } from 'react';
import type { Order } from '@/db/schema';
import { env } from '@/lib/env';
import { sendEmail, siteUrl } from '@/lib/email/send';
import { InternalNewOrder, InternalPrinterError, OrderConfirmation, PaymentFailed, Shipped } from '@/emails/OrderMails';
import { adminOrderUrl, orderMailData } from './mail-data';
import type { OrderStatus } from './status';

/**
 * Mails that follow a status change. Every mail has a fixed idempotency key, so calling this twice
 * (e.g. a second webhook) never sends a second mail.
 */
export async function notifyStatusChange(order: Order, to: OrderStatus, ctx: { paymentId?: string; actor?: string } = {}) {
  if (to === 'betaald') {
    await sendOrderConfirmation(order, ctx.actor);
    await sendInternalNewOrder(order);
  } else if (to === 'betaling_mislukt' || to === 'verlopen') {
    await sendPaymentFailed(order, to === 'verlopen', ctx.paymentId ?? 'onbekend', ctx.actor);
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

export async function sendPaymentFailed(order: Order, expired: boolean, paymentId: string, actor?: string, resendKey?: string) {
  const d = await orderMailData(order);
  return sendEmail({
    type: 'betaling_mislukt',
    to: order.email,
    subject: expired ? `Je betaling voor ${order.number} is verlopen` : `Je betaling voor ${order.number} is niet gelukt`,
    idempotencyKey: resendKey ?? `order:${order.id}:betaling_mislukt:${paymentId}`,
    orderId: order.id,
    actor,
    element: createElement(PaymentFailed, { d, expired, retryUrl: d.orderUrl }),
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

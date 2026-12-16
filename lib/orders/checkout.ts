import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orderEvents, orderItems, orders, payments, type Order } from '@/db/schema';
import { payments as paymentProvider } from '@/lib/integrations/payments';
import { priceBreakdown } from '@/lib/pricing';
import { productFor } from '@/lib/poster/product';
import { orientationOf } from '@/lib/poster/types';
import { estimateDelivery } from '@/lib/print/delivery';
import { randomToken } from '@/lib/security/tokens';
import { assertOrdersOpen } from '@/lib/settings/service';
import { assertWinkel } from '@/lib/site-mode';
import { env } from '@/lib/env';
import { webhookUrl } from '@/lib/webhooks';
import { fullName } from './address';
import { logEvent, nextOrderNumber } from './service';
import { MOLLIE_ACTOR } from './status';
import { transition } from './transition';
import { orderUrl } from './mail-data';
import type { CheckoutData } from './validation';

/**
 * Creates the order (status `concept`). The price is ALWAYS recalculated here from lib/pricing.ts,
 * never taken from the browser. Refused while the order stop is on (OrderStopError), and for a poster whose price is
 * still null, e.g. Zone 3 or several routes (NotForSaleError).
 */
export async function createOrder(data: CheckoutData): Promise<Order> {
  assertWinkel();
  await assertOrdersOpen();
  assertPaymentsAvailable();
  const db = await getDb();
  const shipping = data.isGift && data.shipping ? data.shipping : data.billing;
  const price = priceBreakdown(productFor(data.design.product, data.design.config), shipping.country, 1);
  return db.transaction(async (tx) => {
    const number = await nextOrderNumber(tx);
    const [order] = await tx
      .insert(orders)
      .values({
        number,
        status: 'concept',
        accessToken: randomToken(),
        email: data.email,
        name: fullName(data.billing),
        firstName: data.billing.firstName,
        lastName: data.billing.lastName,
        phone: data.phone || null,
        billingAddress: data.billing,
        shippingAddress: shipping,
        isGift: data.isGift,
        giftMessage: data.isGift && data.giftMessage ? data.giftMessage : null,
        giftWrap: false, // TODO(Martijn): gift wrap has no price yet (lib/pricing.ts), so it cannot be ordered.
        subtotalCents: price.subtotalCents,
        shippingCents: price.shippingCents,
        totalCents: price.totalCents,
      })
      .returning();
    await tx.insert(orderItems).values({
      orderId: order!.id,
      ...data.design.product,
      posterConfig: data.design.config,
      quantity: 1,
      unitPriceCents: price.subtotalCents,
    });
    await logEvent(tx, { orderId: order!.id, type: 'actie', actor: 'klant', reason: 'Bestelling aangemaakt', data: { total: price.totalCents } });
    return order!;
  });
}

export class PaymentStartError extends Error {}

/**
 * Fake payments are only for local use and Vercel previews (lib/env.ts, mockCheckoutAllowed). On a production deployment
 * without a working Mollie key nobody can order: better no shop than orders that can never be paid (phase 12).
 */
export function assertPaymentsAvailable(): void {
  const e = env();
  if (e.modes.payments === 'mock' && !e.mockCheckoutAllowed) throw new PaymentStartError('Bestellen kan nog niet: betalen is nog niet ingesteld.');
}

/**
 * May the customer (still) pay this order? After a failed or expired payment, and after the customer stopped the payment
 * at Mollie. NOT after a cancellation in /beheer (possibly of a paid order): both are `geannuleerd`, the timeline knows who did it.
 */
export async function canPayAgain(order: Pick<Order, 'id' | 'status'>): Promise<boolean> {
  if (order.status === 'betaling_mislukt' || order.status === 'verlopen') return true;
  if (order.status !== 'geannuleerd') return false;
  const db = await getDb();
  const [last] = await db
    .select({ actor: orderEvents.actor })
    .from(orderEvents)
    .where(and(eq(orderEvents.orderId, order.id), eq(orderEvents.type, 'status'), eq(orderEvents.toStatus, 'geannuleerd')))
    .orderBy(desc(orderEvents.createdAt))
    .limit(1);
  return last?.actor === MOLLIE_ACTOR;
}

/**
 * Creates a new Mollie payment for the order and moves it to `wacht_op_betaling`.
 * Allowed from concept (first attempt) and whenever canPayAgain() says so ("opnieuw betalen").
 * We send Mollie no name or address. If that ever changes: billingAddress.givenName / familyName from firstName / lastName.
 * Refused while the order stop is on (OrderStopError). Payments that already run at Mollie and their webhooks are not affected.
 * Docs: https://docs.mollie.com/reference/create-payment
 */
export async function startPayment(orderId: string, actorLabel = 'klant'): Promise<{ checkoutUrl: string }> {
  assertWinkel();
  await assertOrdersOpen();
  assertPaymentsAvailable();
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) throw new PaymentStartError('Bestelling niet gevonden');
  if (order.status !== 'concept' && !(await canPayAgain(order))) throw new PaymentStartError('Deze bestelling kan nu niet betaald worden.');

  // Expected delivery as of this payment (again for "opnieuw betalen": the old period may have passed). Takes at most
  // 4 seconds, is usually still in the cache from the checkout page, and never blocks the payment.
  const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const { country, postalCode, city } = order.shippingAddress;
  const deliveryEstimate = item
    ? await estimateDelivery({ format: item.format, paper: item.paper, frame: item.frame, orientation: orientationOf(item.posterConfig), country, postalCode, city })
    : null;
  await db.update(orders).set({ deliveryEstimate }).where(eq(orders.id, orderId));

  const previous = await db.select().from(payments).where(eq(payments.orderId, orderId));
  const provider = paymentProvider();
  const p = await provider.createPayment({
    amountCents: order.totalCents,
    description: `Taper bestelling ${order.number}`,
    redirectUrl: orderUrl(order),
    webhookUrl: webhookUrl('/api/webhooks/mollie'),
    orderId: order.id,
    idempotencyKey: `${order.id}:poging:${previous.length + 1}`,
  });
  if (!p.checkoutUrl) throw new PaymentStartError('Geen betaallink ontvangen');
  await db
    .insert(payments)
    .values({ orderId: order.id, molliePaymentId: p.id, status: p.status, amountCents: order.totalCents, checkoutUrl: p.checkoutUrl })
    .onConflictDoNothing();
  await logEvent(db, { orderId: order.id, type: 'betaling', actor: actorLabel, reason: 'Betaling gestart', data: { molliePaymentId: p.id, mode: provider.mode } });
  await transition(order.id, 'wacht_op_betaling', 'customer', { actorLabel, expectFrom: [order.status] });
  return { checkoutUrl: p.checkoutUrl };
}

export async function findOrderForCustomer(number: string, token: string): Promise<Order | null> {
  if (!number || !token || token.length > 100) return null;
  const db = await getDb();
  const [o] = await db.select().from(orders).where(and(eq(orders.number, number), eq(orders.accessToken, token)));
  return o ?? null;
}

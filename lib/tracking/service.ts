import { and, eq, inArray, isNull } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orderItems, orders } from '@/db/schema';
import { env } from '@/lib/env';
import { PAID_STATUSES } from '@/lib/orders/status';
import type { PurchaseInput } from './datalayer';

/** Google Tag Manager (and therefore the dataLayer) only with TRACKING_MODE=live and a valid NEXT_PUBLIC_GTM_ID. */
export function trackingEnabled(): boolean {
  return env().modes.tracking === 'live';
}

/**
 * Claims the one-time `purchase` event for an order. Returns the data for the event only if:
 * - tracking is on,
 * - the order status IN THE DATABASE is paid (or further), and
 * - the event was never handed out before (atomic: concurrent requests cannot both win).
 * Otherwise null. The order row is never passed to the browser, only the PurchaseInput.
 */
export async function claimPurchaseEvent(orderId: string, enabled = trackingEnabled()): Promise<PurchaseInput | null> {
  if (!enabled) return null;
  const db = await getDb();
  const [claimed] = await db
    .update(orders)
    .set({ purchaseTrackedAt: new Date() })
    .where(and(eq(orders.id, orderId), isNull(orders.purchaseTrackedAt), inArray(orders.status, [...PAID_STATUSES])))
    .returning({ number: orders.number, subtotalCents: orders.subtotalCents, shippingCents: orders.shippingCents, discountCents: orders.discountCents });
  if (!claimed) return null;
  const items = await db
    .select({ format: orderItems.format, paper: orderItems.paper, frame: orderItems.frame, unitPriceCents: orderItems.unitPriceCents, quantity: orderItems.quantity })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
  // With a discount code: the amount really paid (always one poster). The code itself is not sent. A gift card does not
  // lower the value: the poster was sold for its price, and buying the card itself is not counted as a purchase.
  const { discountCents, ...order } = claimed;
  const paid = (cents: number) => Math.max(0, cents - discountCents);
  return { ...order, subtotalCents: paid(order.subtotalCents), items: items.map((i) => ({ ...i, unitPriceCents: paid(i.unitPriceCents) })) };
}

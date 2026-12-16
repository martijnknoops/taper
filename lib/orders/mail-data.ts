import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orderItems, type Order } from '@/db/schema';
import { deliveryText } from '@/lib/delivery';
import { siteUrl } from '@/lib/email/send';
import { priceBreakdown } from '@/lib/pricing';
import { productFor } from '@/lib/poster/product';
import type { OrderMailData } from '@/emails/OrderMails';

export function orderUrl(o: Pick<Order, 'number' | 'accessToken'>): string {
  return `${siteUrl()}/bestelling/${o.number}?t=${encodeURIComponent(o.accessToken)}`;
}

export function adminOrderUrl(o: Pick<Order, 'id'>): string {
  return `${siteUrl()}/beheer/bestellingen/${o.id}`;
}

export async function orderMailData(order: Order): Promise<OrderMailData> {
  const db = await getDb();
  const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const lines = item ? priceBreakdown(productFor(item, item.posterConfig), order.shippingAddress.country, item.quantity).lines : [];
  return {
    siteUrl: siteUrl(),
    number: order.number,
    name: order.name,
    firstName: order.firstName,
    orderUrl: orderUrl(order),
    lines,
    shippingCents: order.shippingCents,
    // Only the code, never the label (name of the tester).
    discount: order.discountCode ? { code: order.discountCode, cents: order.discountCents } : null,
    totalCents: order.totalCents,
    shippingAddress: order.shippingAddress,
    isGift: order.isGift,
    giftMessage: order.giftMessage,
    delivery: deliveryText(order.deliveryEstimate),
    posterTitle: item?.posterConfig.texts.title ?? '',
  };
}

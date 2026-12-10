import { getDb } from '@/db/client';
import { orderItems, orders } from '@/db/schema';
import { nextOrderNumber } from '@/lib/orders/service';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { priceBreakdown } from '@/lib/pricing';
import { randomToken } from '@/lib/security/tokens';

export async function createTestOrder(status: typeof orders.$inferInsert.status = 'concept') {
  const db = await getDb();
  const product = { format: '30x40', paper: 'mat', frame: 'geen' } as const;
  const price = priceBreakdown(product);
  const address = { name: 'Test Persoon', street: 'Voorbeeldstraat 1', postalCode: '3500', city: 'Hasselt', country: 'BE' as const };
  const [o] = await db
    .insert(orders)
    .values({
      number: await nextOrderNumber(db),
      status,
      accessToken: randomToken(),
      email: 'test@voorbeeld.test',
      name: address.name,
      billingAddress: address,
      shippingAddress: address,
      subtotalCents: price.subtotalCents,
      shippingCents: price.shippingCents,
      totalCents: price.totalCents,
    })
    .returning();
  await db.insert(orderItems).values({ orderId: o!.id, ...product, posterConfig: demoPosterConfig('half'), unitPriceCents: price.subtotalCents });
  return o!;
}

import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orderItems, orders, payments } from '@/db/schema';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { processMolliePayment } from '@/lib/orders/payments';
import { checkoutSchema } from '@/lib/orders/validation';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { PRICES } from '@/lib/pricing';

/**
 * docs/prijzen-aanpassen.md, point 6: existing orders and running payments keep their stored amount.
 * We simulate a deploy with new prices by changing PRICES in memory between "before" and "after".
 */
const original = PRICES.poster['30x40'];
const setPosterPrice = (cents: number) => ((PRICES.poster as Record<string, number>)['30x40'] = cents);

afterEach(() => setPosterPrice(original));

function checkoutData() {
  const config = demoPosterConfig('half');
  return checkoutSchema.parse({
    design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
    email: 'koper@voorbeeld.test',
    phone: '',
    billing: { firstName: 'Test', lastName: 'Koper', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
    isGift: false,
    acceptTerms: true,
  });
}

describe('prijswijziging', () => {
  it('de webhook van een bestelling van vóór de prijswijziging wordt gewoon betaald, met het oude bedrag', async () => {
    const before = await createOrder(checkoutData());
    await startPayment(before.id);
    const db = await getDb();
    const [p] = await db.select().from(payments).where(eq(payments.orderId, before.id));
    expect(before.totalCents).toBe(original);

    setPosterPrice(original + 1000); // "deploy" with a new price

    await setMockPaymentStatus(p!.molliePaymentId, 'paid');
    expect((await processMolliePayment(p!.molliePaymentId)).outcome).toBe('verwerkt');
    const [o] = await db.select().from(orders).where(eq(orders.id, before.id));
    expect(o!.status).toBe('betaald');
    expect(o!.totalCents).toBe(original);
    const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, before.id));
    expect(item!.unitPriceCents).toBe(original);

    // A new order after the change gets the new price.
    const after = await createOrder(checkoutData());
    expect(after.totalCents).toBe(original + 1000);
  });

  it('opnieuw betalen na een prijswijziging gebruikt het opgeslagen bedrag van de bestelling', async () => {
    const order = await createOrder(checkoutData());
    await startPayment(order.id);
    const db = await getDb();
    const [first] = await db.select().from(payments).where(eq(payments.orderId, order.id));
    await setMockPaymentStatus(first!.molliePaymentId, 'failed');
    await processMolliePayment(first!.molliePaymentId);

    setPosterPrice(original + 500);
    await startPayment(order.id);
    const all = await db.select().from(payments).where(eq(payments.orderId, order.id));
    expect(all).toHaveLength(2);
    for (const p of all) expect(p.amountCents).toBe(original);
  });
});

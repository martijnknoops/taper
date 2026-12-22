import { describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { emailLog, orders, payments } from '@/db/schema';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { processMolliePayment } from '@/lib/orders/payments';
import { checkoutSchema } from '@/lib/orders/validation';
import { setMockPaymentAmount, setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { getDb as db0 } from '@/db/client';
import { mockPayments } from '@/db/schema';

function checkoutInput(overrides: Record<string, unknown> = {}) {
  const config = demoPosterConfig('half');
  return {
    design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '50x70', paper: 'zijdeglans', frame: 'eiken' } },
    email: 'Koper@Voorbeeld.test',
    phone: '',
    billing: { firstName: 'Test', lastName: 'Koper', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
    isGift: false,
    acceptTerms: true,
    ...overrides,
  };
}

async function newPaidFlow() {
  const data = checkoutSchema.parse(checkoutInput());
  const order = await createOrder(data);
  const { checkoutUrl } = await startPayment(order.id);
  const db = await getDb();
  const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));
  return { order, payment: p!, checkoutUrl };
}

async function statusOf(id: string) {
  const db = await getDb();
  const [o] = await db.select().from(orders).where(eq(orders.id, id));
  return o!.status;
}

async function mails(orderId: string, type: string) {
  const db = await getDb();
  return db.select().from(emailLog).where(and(eq(emailLog.orderId, orderId), eq(emailLog.type, type)));
}

describe('bestellen', () => {
  it('berekent de prijs op de server, niet in de browser', async () => {
    const data = checkoutSchema.parse(checkoutInput());
    const order = await createOrder(data);
    expect(order.totalCents).toBe(14900); // 50x70 ingelijst 149, zijdeglans zonder meerprijs
    expect(order.status).toBe('concept');
    expect(order.number).toMatch(/^TP-\d{4}-\d{5}$/);
    expect(order.email).toBe('koper@voorbeeld.test');
  });

  it('weigert een ontwerp met de voorbeeldrit', () => {
    const r = checkoutSchema.safeParse(checkoutInput({ design: { config: demoPosterConfig('half'), product: { format: '30x40', paper: 'mat', frame: 'geen' } } }));
    expect(r.success).toBe(false);
  });

  it('controleert postcodes per land en vraagt een leveradres bij een cadeau', () => {
    expect(checkoutSchema.safeParse(checkoutInput({ billing: { firstName: 'A', lastName: 'B', street: 'Straat', houseNumber: '1', addition: '', postalCode: '123', city: 'Gent', country: 'BE' } })).success).toBe(false);
    const nl = checkoutSchema.parse(checkoutInput({ billing: { firstName: 'A', lastName: 'B', street: 'Straat', houseNumber: '1', addition: '', postalCode: '1234ab', city: 'Utrecht', country: 'NL' } }));
    expect(nl.billing.postalCode).toBe('1234 AB');
    expect(checkoutSchema.safeParse(checkoutInput({ isGift: true })).success).toBe(false);
    expect(checkoutSchema.safeParse(checkoutInput({ acceptTerms: false })).success).toBe(false);
  });

  it('start een betaling met bedrag, beschrijving, redirect, webhook en metadata.orderId', async () => {
    const { order, payment, checkoutUrl } = await newPaidFlow();
    expect(await statusOf(order.id)).toBe('wacht_op_betaling');
    expect(checkoutUrl).toContain('/dev/betaling?id=tr_mock_');
    const db = await db0();
    const [mp] = await db.select().from(mockPayments).where(eq(mockPayments.id, payment.molliePaymentId));
    expect(mp).toMatchObject({ amountValue: '149.00', amountCurrency: 'EUR', description: `Taper bestelling ${order.number}`, metadata: { orderId: order.id } });
    expect(mp!.webhookUrl).toBe('http://localhost:3000/api/webhooks/mollie');
    expect(mp!.redirectUrl).toContain(`/bestelling/${order.number}?t=`);
  });
});

describe('Mollie-webhook', () => {
  it('betaald: status betaald, één bevestiging, ook bij een dubbele webhook', async () => {
    const { order, payment } = await newPaidFlow();
    await setMockPaymentStatus(payment.molliePaymentId, 'paid');
    expect((await processMolliePayment(payment.molliePaymentId)).outcome).toBe('verwerkt');
    expect((await processMolliePayment(payment.molliePaymentId)).outcome).toBe('ongewijzigd');
    expect(await statusOf(order.id)).toBe('betaald');
    expect(await mails(order.id, 'bestelbevestiging')).toHaveLength(1);
    expect(await mails(order.id, 'intern_nieuwe_bestelling')).toHaveLength(1);
  });

  it('nog niet betaald (open): niets verandert en er gaat geen bevestiging uit', async () => {
    const { order, payment } = await newPaidFlow();
    expect((await processMolliePayment(payment.molliePaymentId)).outcome).toBe('genegeerd');
    expect(await statusOf(order.id)).toBe('wacht_op_betaling');
    expect(await mails(order.id, 'bestelbevestiging')).toHaveLength(0);
  });

  it('een afwijkend bedrag maakt de bestelling nooit betaald', async () => {
    const { order, payment } = await newPaidFlow();
    await setMockPaymentAmount(payment.molliePaymentId, '1.00');
    await setMockPaymentStatus(payment.molliePaymentId, 'paid');
    expect((await processMolliePayment(payment.molliePaymentId)).outcome).toBe('afwijking');
    expect(await statusOf(order.id)).toBe('wacht_op_betaling');
  });

  it('een andere metadata.orderId maakt de bestelling nooit betaald', async () => {
    const { order, payment } = await newPaidFlow();
    const db = await db0();
    await db.update(mockPayments).set({ metadata: { orderId: 'iets-anders' }, status: 'paid' }).where(eq(mockPayments.id, payment.molliePaymentId));
    expect((await processMolliePayment(payment.molliePaymentId)).outcome).toBe('afwijking');
    expect(await statusOf(order.id)).toBe('wacht_op_betaling');
  });

  it('onbekend of ongeldig id: geen fout, niets verandert', async () => {
    expect((await processMolliePayment('tr_bestaatniet')).outcome).toBe('onbekend');
    expect((await processMolliePayment("'; drop table orders;--")).outcome).toBe('onbekend');
  });

  it('mislukt → mail met opnieuw betalen; nieuwe poging → betaald; oude webhook draait niets terug', async () => {
    const { order, payment } = await newPaidFlow();
    await setMockPaymentStatus(payment.molliePaymentId, 'failed');
    await processMolliePayment(payment.molliePaymentId);
    expect(await statusOf(order.id)).toBe('betaling_mislukt');
    const failMails = await mails(order.id, 'betaling_mislukt');
    expect(failMails).toHaveLength(1);
    expect(failMails[0]!.previewHtml).toContain('Opnieuw betalen');

    await startPayment(order.id);
    expect(await statusOf(order.id)).toBe('wacht_op_betaling');
    // De oude (mislukte) betaling meldt zich nog eens: geen effect.
    await processMolliePayment(payment.molliePaymentId);
    expect(await statusOf(order.id)).toBe('wacht_op_betaling');

    const db = await getDb();
    const all = await db.select().from(payments).where(eq(payments.orderId, order.id));
    expect(all).toHaveLength(2);
    const second = all.find((p) => p.id !== payment.id)!;
    await setMockPaymentStatus(second.molliePaymentId, 'paid');
    await processMolliePayment(second.molliePaymentId);
    expect(await statusOf(order.id)).toBe('betaald');
  });

  it('verlopen → status verlopen en mail', async () => {
    const { order, payment } = await newPaidFlow();
    await setMockPaymentStatus(payment.molliePaymentId, 'expired');
    await processMolliePayment(payment.molliePaymentId);
    expect(await statusOf(order.id)).toBe('verlopen');
    expect(await mails(order.id, 'betaling_verlopen')).toHaveLength(1);
  });

  it('een betaalde bestelling kan niet opnieuw betaald worden', async () => {
    const { order, payment } = await newPaidFlow();
    await setMockPaymentStatus(payment.molliePaymentId, 'paid');
    await processMolliePayment(payment.molliePaymentId);
    await expect(startPayment(order.id)).rejects.toThrow();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { POST as deliveryRoute } from '@/app/api/levertijd/route';
import { getDb } from '@/db/client';
import { orders, payments, printJobs } from '@/db/schema';
import { GENERAL_DELIVERY, deliveryText } from '@/lib/delivery';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { buildDraftOrderBody, cheapestMethod, quoteMethods } from '@/lib/integrations/print/gelato-body';
import { createGelatoPrint } from '@/lib/integrations/print/live';
import { mockPrintProvider } from '@/lib/integrations/print/mock';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { orderMailData } from '@/lib/orders/mail-data';
import { processMolliePayment } from '@/lib/orders/payments';
import { checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { clearEstimateCache, deliveryRange, estimateDelivery, lookUpDeliveryTimes, type EstimateRequest } from '@/lib/print/delivery';
import { createDraftOrder, generatePrintFile } from '@/lib/print/service';
import { shortFactsText, zone2ProductJsonLd } from '@/lib/structured-data';

/** Phase 15, part D: delivery time from Gelato's quote. Everything mocked, nothing goes to Gelato. */

const method = (uid: string, price: number, from: string | null, to: string | null, days = [3, 5]) => ({
  shipmentMethodUid: uid,
  name: uid,
  type: 'normal',
  price,
  currency: 'EUR',
  minDeliveryDays: days[0],
  maxDeliveryDays: days[1],
  minDeliveryDate: from,
  maxDeliveryDate: to,
});
const quoteBody = (...methods: unknown[]) => ({ quotes: [{ shipmentMethods: methods }] });
const okCall = (body: unknown) => ({ ok: true, request: {}, response: { status: 200, body }, externalId: null, status: 'ok', trackingUrl: null, error: null, uncertain: false });
const FAST = method('snel', 12, '2026-12-18', '2026-12-19');
const NORMAL = method('gewoon', 5, '2026-12-22', '2026-12-24');
const PERIOD = 'Verwachte levering: tussen 22 december 2026 en 24 december 2026';

const request: EstimateRequest = { format: '30x40', paper: 'mat', frame: 'geen', orientation: 'staand', country: 'BE', postalCode: '3500', city: 'Hasselt' };
const billing = { firstName: 'Test', lastName: 'Levering', street: 'Teststraat', houseNumber: '5', addition: '', postalCode: '3500', city: 'Hasselt', country: 'BE' as const };

async function newOrder() {
  const config = demoPosterConfig('half');
  const data = checkoutSchema.parse({
    design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
    email: 'levering@voorbeeld.test',
    phone: '',
    billing,
    isGift: false,
    acceptTerms: true,
  });
  return createOrder(data);
}
const reload = async (id: string) => (await (await getDb()).select().from(orders).where(eq(orders.id, id)))[0]!;

beforeEach(() => {
  clearEstimateCache();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('offerte lezen', () => {
  it('kiest de goedkoopste verzendmethode, neemt haar datums over en vraagt niet twee keer hetzelfde', async () => {
    const quote = vi.spyOn(mockPrintProvider, 'quote').mockResolvedValue(okCall(quoteBody(FAST, NORMAL)));
    const e = await estimateDelivery(request);
    expect(e).toMatchObject({ from: '2026-12-22', to: '2026-12-24', shipmentMethodUid: 'gewoon' });
    expect(deliveryText(e)).toBe(PERIOD);
    expect(quote.mock.calls[0]![1]).toBe(4000);
    await estimateDelivery({ ...request, city: 'hasselt' });
    expect(quote).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['fout van Gelato', { ...okCall(null), ok: false, response: null, error: 'HTTP 500' }],
    ['leeg antwoord', okCall({ quotes: [] })],
    ['geen datums', okCall(quoteBody(method('a', 5, null, null)))],
    ['onzin als datum', okCall(quoteBody(method('a', 5, 'binnenkort', 'later')))],
    ['einde voor het begin', okCall(quoteBody(method('a', 5, '2026-12-24', '2026-12-22')))],
  ])('%s: geen datum', async (_name, call) => {
    vi.spyOn(mockPrintProvider, 'quote').mockResolvedValue(call);
    expect(await estimateDelivery(request)).toBeNull();
  });

  it('time-out: geen datum en geen tweede poging', async () => {
    const quote = vi.spyOn(mockPrintProvider, 'quote').mockRejectedValue(new Error('time-out'));
    expect(await estimateDelivery(request)).toBeNull();
    expect(quote).toHaveBeenCalledTimes(1);
  });

  it('vreemde antwoorden geven een lege lijst', () => {
    for (const r of [null, {}, { body: null }, { body: { quotes: 'x' } }, { body: { quotes: [null] } }]) expect(quoteMethods(r)).toEqual([]);
    expect(cheapestMethod([])).toBeNull();
  });

  it('zonder periode en zonder algemene tekst tonen we niets', () => {
    expect(deliveryText(null, null)).toBeNull();
    expect(deliveryText(null, { text: 'Voorbeeldtekst.', minDays: 1, maxDays: 2 })).toBe('Voorbeeldtekst.');
  });
});

describe('/api/levertijd', () => {
  const post = (body: unknown) => deliveryRoute(new Request('http://localhost/api/levertijd', { method: 'POST', body: JSON.stringify(body) }));

  it('een postcode die niet bij het land past wordt geweigerd', async () => {
    expect((await post({ ...request, country: 'NL' })).status).toBe(400);
    expect((await post('onzin')).status).toBe(400);
  });
});

describe('bij de bestelling', () => {
  it('bewaart de periode bij het betalen, toont ze in de mail en bestelt met dezelfde verzendmethode', async () => {
    const quote = vi.spyOn(mockPrintProvider, 'quote').mockResolvedValue(okCall(quoteBody(FAST, NORMAL)));
    const order = await newOrder();
    await startPayment(order.id);
    const saved = await reload(order.id);
    expect(saved.deliveryEstimate).toMatchObject({ from: '2026-12-22', to: '2026-12-24', shipmentMethodUid: 'gewoon' });
    expect((await orderMailData(saved)).delivery).toBe(PERIOD);
    // Before the payment Gelato gets no name, street or e-mail address of the customer.
    const sent = JSON.stringify(quote.mock.calls[0]![0]);
    expect(sent).toContain('Hasselt');
    for (const secret of ['Levering"', 'Teststraat', 'levering@voorbeeld.test']) expect(sent).not.toContain(secret);

    const db = await getDb();
    const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));
    await setMockPaymentStatus(p!.molliePaymentId, 'paid');
    await processMolliePayment(p!.molliePaymentId);
    await generatePrintFile(order.id, 'test');
    expect((await createDraftOrder(order.id, 'test')).ok).toBe(true);
    const jobs = await db.select().from(printJobs).where(eq(printJobs.orderId, order.id));
    expect(JSON.stringify(jobs.map((j) => j.request))).toContain('"shipmentMethodUid":"gewoon"');
  });

  it('een mislukte offerte houdt het betalen niet tegen; de mail toont dan alleen de algemene termijn', async () => {
    vi.spyOn(mockPrintProvider, 'quote').mockRejectedValue(new Error('stuk'));
    const order = await newOrder();
    expect((await startPayment(order.id)).checkoutUrl).toBeTruthy();
    const saved = await reload(order.id);
    expect(saved.deliveryEstimate).toBeNull();
    expect((await orderMailData(saved)).delivery).toBe(GENERAL_DELIVERY?.text ?? null);
  });

  it('zonder gekozen methode staat het veld niet in de bestelling: Gelato neemt dan de goedkoopste', () => {
    const input = {
      orderNumber: 'TP-2026-00001',
      orderId: 'x',
      email: 'a@voorbeeld.test',
      phone: null,
      shippingAddress: billing,
      items: [{ itemReferenceId: 'i', productKey: 'k', productUid: 'u', fileUrl: 'https://x/y.pdf', quantity: 1 }],
    };
    expect(buildDraftOrderBody(input)).not.toHaveProperty('shipmentMethodUid');
    expect(buildDraftOrderBody({ ...input, shipmentMethodUid: 'gewoon' })).toMatchObject({ orderType: 'draft', shipmentMethodUid: 'gewoon' });
  });
});

describe('beheer en algemene tekst', () => {
  it('"Levertijden opvragen": vier offertes, nooit een bestelling', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(quoteBody(FAST, NORMAL))));
    const rows = await lookUpDeliveryTimes(createGelatoPrint('nep-sleutel', 'draft'));
    expect(rows.map((r) => r.country)).toEqual(['BE', 'NL', 'BE', 'NL']);
    expect(fetchSpy.mock.calls.length).toBeGreaterThan(0);
    for (const [url] of fetchSpy.mock.calls) expect(String(url)).toMatch(/\/v4\/orders:quote$/);
    expect(JSON.stringify(rows)).not.toContain('nep-sleutel');
  });

  it('toont het minimum en maximum van de gekozen methode', async () => {
    const days = [[3, 5], [4, 6], [5, 8], [6, 9]];
    const quote = vi.fn();
    for (const d of days) quote.mockResolvedValueOnce(okCall(quoteBody(method('snel', 20, '2026-12-17', '2026-12-18', [1, 1]), method('gewoon', 5, '2026-12-22', '2026-12-24', d))));
    expect(deliveryRange(await lookUpDeliveryTimes({ ...mockPrintProvider, quote }))).toEqual({ minDays: 3, maxDays: 9 });
    expect(deliveryRange([])).toBeNull();
  });

  it('deliveryTime en de korte feiten pas als de algemene termijn is ingevuld', () => {
    const general = { text: 'Voorbeeldtermijn voor de test.', minDays: 4, maxDays: 9 };
    expect(JSON.stringify(zone2ProductJsonLd('/zone-2', null))).not.toContain('deliveryTime');
    expect(JSON.stringify(zone2ProductJsonLd('/zone-2', general))).toContain('"maxValue":9');
    expect(shortFactsText(general)).toContain(general.text);
    expect(shortFactsText(null)).not.toContain(general.text);
  });
});

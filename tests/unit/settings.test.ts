import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orders, payments, settingsEvents } from '@/db/schema';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { processMolliePayment } from '@/lib/orders/payments';
import { checkoutSchema } from '@/lib/orders/validation';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { noticeSchema, orderStopSchema } from '@/lib/settings/schema';
import { OrderStopError, assertOrdersOpen, readSettings, recentSettingsEvents, saveSetting } from '@/lib/settings/service';

const ADMIN = 'beheer:beheer@taper.test';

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

afterEach(async () => {
  await saveSetting('bestelstop', { enabled: false, message: '' }, ADMIN);
});

describe('instellingen: validatie', () => {
  it('melding: max. 200 tekens, tekst verplicht als ze aan staat', () => {
    expect(noticeSchema.safeParse({ enabled: true, text: 'Tot 6 januari geen levering.', link: '' }).success).toBe(true);
    expect(noticeSchema.safeParse({ enabled: true, text: 'x'.repeat(200), link: '' }).success).toBe(true);
    expect(noticeSchema.safeParse({ enabled: true, text: 'x'.repeat(201), link: '' }).success).toBe(false);
    expect(noticeSchema.safeParse({ enabled: true, text: '   ', link: '' }).success).toBe(false);
    expect(noticeSchema.safeParse({ enabled: false, text: '', link: '' }).success).toBe(true);
  });

  it('link alleen https:// of intern', () => {
    const ok = (link: string) => noticeSchema.safeParse({ enabled: true, text: 'Nieuws', link }).success;
    expect(ok('https://taper.be/zone-2')).toBe(true);
    expect(ok('/zone-2#collectie')).toBe(true);
    expect(ok('')).toBe(true);
    expect(ok('http://taper.be')).toBe(false);
    expect(ok('javascript:alert(1)')).toBe(false);
    expect(ok('data:text/html,hoi')).toBe(false);
    expect(ok('//kwaad.example')).toBe(false);
    expect(ok('https://taper.be/"><script>')).toBe(false);
  });

  it('bestelstop: tekst max. 300 tekens, aan/uit verplicht', () => {
    expect(orderStopSchema.safeParse({ enabled: true, message: 'Tot 6 januari nemen we geen bestellingen aan.' }).success).toBe(true);
    expect(orderStopSchema.safeParse({ enabled: true, message: 'x'.repeat(301) }).success).toBe(false);
    expect(orderStopSchema.safeParse({ enabled: 'ja', message: '' }).success).toBe(false);
  });

  it('ongeldige invoer wordt niet opgeslagen en niet gelogd', async () => {
    const before = (await recentSettingsEvents()).length;
    const res = await saveSetting('melding', { enabled: true, text: 'Hoi', link: 'javascript:alert(1)' }, ADMIN);
    expect(res.ok).toBe(false);
    expect((await recentSettingsEvents()).length).toBe(before);
    expect((await readSettings()).melding.enabled).toBe(false);
  });

  it('onbekende velden (bv. een prijs) worden genegeerd', async () => {
    await saveSetting('melding', { enabled: false, text: '', link: '', prijs: 100 }, ADMIN);
    const db = await getDb();
    const rows = await db.select().from(settingsEvents);
    expect(JSON.stringify(rows)).not.toContain('prijs');
  });
});

describe('instellingen: logging', () => {
  it('elke wijziging komt in settings_events met wie, oud en nieuw', async () => {
    await saveSetting('melding', { enabled: true, text: 'Eerste melding', link: '/zone-2' }, ADMIN);
    const res = await saveSetting('melding', { enabled: true, text: 'Tweede melding', link: '' }, 'beheer:ander@taper.test');
    expect(res).toEqual({ ok: true, changed: true });
    const [last] = await recentSettingsEvents(1);
    expect(last).toMatchObject({
      actor: 'beheer:ander@taper.test',
      setting: 'melding',
      oldValue: { enabled: true, text: 'Eerste melding', link: '/zone-2' },
      newValue: { enabled: true, text: 'Tweede melding', link: '' },
    });
    expect(last!.createdAt).toBeInstanceOf(Date);
    expect((await readSettings()).melding.text).toBe('Tweede melding');
  });

  it('opslaan zonder wijziging logt niets', async () => {
    await saveSetting('melding', { enabled: false, text: 'Stil', link: '' }, ADMIN);
    const before = (await recentSettingsEvents()).length;
    expect(await saveSetting('melding', { enabled: false, text: 'Stil', link: '' }, ADMIN)).toEqual({ ok: true, changed: false });
    expect((await recentSettingsEvents()).length).toBe(before);
  });
});

describe('bestelstop', () => {
  it('weigert nieuwe bestellingen en nieuwe betalingen', async () => {
    const open = await createOrder(checkoutData());
    await saveSetting('bestelstop', { enabled: true, message: 'Tot 6 januari nemen we geen bestellingen aan.' }, ADMIN);
    await expect(assertOrdersOpen()).rejects.toThrow('Tot 6 januari');
    await expect(createOrder(checkoutData())).rejects.toBeInstanceOf(OrderStopError);
    await expect(startPayment(open.id)).rejects.toBeInstanceOf(OrderStopError);
    const db = await getDb();
    expect(await db.select().from(payments).where(eq(payments.orderId, open.id))).toHaveLength(0);
  });

  it('zonder tekst krijgt de bezoeker een standaardtekst', async () => {
    await saveSetting('bestelstop', { enabled: true, message: '' }, ADMIN);
    await expect(createOrder(checkoutData())).rejects.toThrow('We nemen tijdelijk geen bestellingen aan');
  });

  it('de webhook van een lopende betaling werkt gewoon door', async () => {
    const order = await createOrder(checkoutData());
    await startPayment(order.id);
    const db = await getDb();
    const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));

    await saveSetting('bestelstop', { enabled: true, message: 'Even pauze.' }, ADMIN);
    await setMockPaymentStatus(p!.molliePaymentId, 'paid');
    const res = await processMolliePayment(p!.molliePaymentId);
    expect(res.outcome).toBe('verwerkt');
    const [o] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(o!.status).toBe('betaald');
  });

  it('uitzetten opent het bestellen opnieuw', async () => {
    await saveSetting('bestelstop', { enabled: true, message: '' }, ADMIN);
    await saveSetting('bestelstop', { enabled: false, message: '' }, ADMIN);
    const o = await createOrder(checkoutData());
    await expect(startPayment(o.id)).resolves.toHaveProperty('checkoutUrl');
  });
});

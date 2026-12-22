import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { MIGRATIONS_FOLDER, getDb } from '@/db/client';
import { emailLog, orderEvents, orders, payments, type Address } from '@/db/schema';
import { buildDraftOrderBody, buildQuoteBody } from '@/lib/integrations/print/gelato-body';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { fullName, streetLine } from '@/lib/orders/address';
import { canPayAgain, createOrder, startPayment } from '@/lib/orders/checkout';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';
import { transition } from '@/lib/orders/transition';
import { addressSchema, checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { placeMarkers } from '@/lib/poster/markers';
import { renderPoster } from '@/lib/poster/render';
import { renderPosterPdf } from '@/lib/print/pdf';
import { marathon } from './marathon';

const billing = { firstName: 'Jan', lastName: 'Van den Voorbeeld', street: 'Kerkstraat', houseNumber: '12', addition: 'bus 3', postalCode: '9000', city: 'Gent', country: 'BE' as const };

async function newOrder() {
  const config = demoPosterConfig('half');
  const order = await createOrder(
    checkoutSchema.parse({
      design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
      email: 'fase14@voorbeeld.test',
      billing,
      isGift: false,
      acceptTerms: true,
    }),
  );
  await startPayment(order.id);
  return order;
}

async function openPayment(orderId: string) {
  const db = await getDb();
  const [p] = await db.select().from(payments).where(and(eq(payments.orderId, orderId), eq(payments.status, 'open')));
  return p!.molliePaymentId;
}
async function current(id: string) {
  const db = await getDb();
  return (await db.select().from(orders).where(eq(orders.id, id)))[0]!;
}
async function mailsOf(id: string) {
  const db = await getDb();
  return db.select().from(emailLog).where(eq(emailLog.orderId, id));
}
async function eventsOf(id: string) {
  const db = await getDb();
  return db.select().from(orderEvents).where(eq(orderEvents.orderId, id));
}

describe('A. één mail per type en per bestelling', () => {
  it.each([
    ['paid', ['bestelbevestiging', 'intern_nieuwe_bestelling']],
    ['failed', ['betaling_mislukt']],
    ['expired', ['betaling_verlopen']],
    ['canceled', ['betaling_geannuleerd']],
  ] as const)('%s: vier webhooks, waarvan twee tegelijk', async (status, types) => {
    const order = await newOrder();
    const id = await openPayment(order.id);
    await setMockPaymentStatus(id, status);
    const first = await Promise.all([processMolliePayment(id), processMolliePayment(id)]);
    expect(first.filter((r) => r.outcome === 'verwerkt')).toHaveLength(1);
    const events = (await eventsOf(order.id)).length;
    expect((await processMolliePayment(id)).outcome).toBe('ongewijzigd');
    expect((await processMolliePayment(id)).outcome).toBe('ongewijzigd');
    expect(await eventsOf(order.id)).toHaveLength(events);
    expect((await mailsOf(order.id)).map((m) => m.type).sort()).toEqual([...types]);
  });

  it('een tweede mislukte poging geeft geen tweede mail', async () => {
    const order = await newOrder();
    for (let i = 0; i < 2; i++) {
      if (i) await startPayment(order.id);
      const id = await openPayment(order.id);
      await setMockPaymentStatus(id, 'failed');
      await processMolliePayment(id);
      expect((await current(order.id)).status).toBe('betaling_mislukt');
    }
    expect(await mailsOf(order.id)).toHaveLength(1);
  });

  it('na een mislukte betaling start er geen printstap (en geen foutregel in de tijdlijn)', async () => {
    const order = await newOrder();
    const id = await openPayment(order.id);
    await setMockPaymentStatus(id, 'failed');
    await processMolliePayment(id);
    const before = (await eventsOf(order.id)).length;
    await runAfterPaid(order.id);
    expect(await eventsOf(order.id)).toHaveLength(before);
  });
});

describe('B. geannuleerd is niet mislukt', () => {
  it('door de klant: eigen status en tekst, later toch betalen kan', async () => {
    const order = await newOrder();
    const id = await openPayment(order.id);
    await setMockPaymentStatus(id, 'canceled');
    await processMolliePayment(id);
    const now = await current(order.id);
    expect(now.status).toBe('geannuleerd');
    const [mail] = await mailsOf(order.id);
    expect(mail!.subject).toBe(`Je bestelling ${order.number} is geannuleerd`);
    expect(mail!.previewText).toContain('niets aangerekend');
    expect(mail!.previewText).not.toContain('niet gelukt');
    expect(mail!.previewHtml).toContain(`/bestelling/${order.number}`);
    expect(await canPayAgain(now)).toBe(true);
    await startPayment(order.id);
    const second = await openPayment(order.id);
    await setMockPaymentStatus(second, 'paid');
    await processMolliePayment(second);
    expect((await current(order.id)).status).toBe('betaald');
  });

  it('door de beheerder: geen mail "je hebt stopgezet" en niet opnieuw te betalen', async () => {
    const order = await newOrder();
    const id = await openPayment(order.id);
    await setMockPaymentStatus(id, 'paid');
    await processMolliePayment(id);
    await transition(order.id, 'geannuleerd', 'admin', { actorLabel: 'beheer:test', reason: 'test' });
    expect((await mailsOf(order.id)).some((m) => m.type === 'betaling_geannuleerd')).toBe(false);
    expect(await canPayAgain(await current(order.id))).toBe(false);
    await expect(startPayment(order.id)).rejects.toThrow('kan nu niet betaald worden');
  });
});

const circles = (svg: string) =>
  [...svg.matchAll(/<circle data-marker="(\d+)" cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)"/g)].map((m) => ({ num: Number(m[1]), x: Number(m[2]), y: Number(m[3]), r: Number(m[4]) }));
const lines = (svg: string) => [...svg.matchAll(/data-marker-line="(\d+)"/g)].map((m) => Number(m[1]));

function expectAllVisible(svg: string, count: number) {
  const c = circles(svg);
  expect(c.map((x) => x.num)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
  for (const a of c) for (const b of c) if (a.num < b.num) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
}

describe('C. markeringen op de poster', () => {
  const size = { widthMm: 300, heightMm: 400 };

  it('de legende zegt gewoon "Start"', () => {
    const { svg } = renderPoster(marathon(1, 42), size);
    expect(svg).toContain('>Start</text>');
    expect(svg).not.toMatch(/privacyzone|ingekort/i);
  });

  it.each([
    [1, 42],
    [42, 1],
    [1, 2],
    [2, 1],
  ])('start, snelste (km %i) en zwaarste (km %i) vlak bij elkaar: alle drie zichtbaar, met lijntje', (fast, slow) => {
    const cfg = marathon(fast, slow);
    expect([cfg.facts.fastestKm, cfg.facts.slowestKm]).toEqual([fast, slow]);
    for (const s of [size, { widthMm: 500, heightMm: 700 }, { widthMm: 400, heightMm: 300 }]) {
      const { svg } = renderPoster(cfg, s);
      expectAllVisible(svg, 3);
      expect(lines(svg).length).toBeGreaterThan(0);
    }
  });

  it('ver uit elkaar: niets verschoven', () => {
    const { svg } = renderPoster(marathon(14, 28), size);
    expectAllVisible(svg, 3);
    expect(lines(svg)).toEqual([]);
  });

  it('snelste km in het weggeknipte stuk: de marker staat op het begin van de zichtbare route', () => {
    expectAllVisible(renderPoster(marathon(1, 20, 1000), size).svg, 3);
  });

  it('het printbestand verwerkt de verschoven markers zonder waarschuwing', async () => {
    const warn = vi.spyOn(console, 'warn');
    const pdf = await renderPosterPdf(marathon(1, 42), '30x40', 4, 'test');
    expect(pdf.bytes.length).toBeGreaterThan(10_000);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('ook tien markers op één punt blijven binnen de kaart en uit elkaar', () => {
    const placed = placeMarkers(Array.from({ length: 10 }, () => ({ x: 200, y: 200 })), 20, { x: 0, y: 0, w: 800, h: 600 });
    for (const p of placed) expect(p.x >= 20 && p.y >= 20 && p.x <= 780 && p.y <= 580).toBe(true);
    for (const a of placed) for (const b of placed) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(40);
  });
});

describe('D en E. naam, huisnummer en bus', () => {
  const nl = { ...billing, country: 'NL' as const, postalCode: '1234 AB' };

  it('schrijft de adresregel op de Belgische en Nederlandse manier', () => {
    const cases: [Address, string][] = [
      [billing, 'Kerkstraat 12 bus 3'],
      [{ ...billing, addition: '3' }, 'Kerkstraat 12 bus 3'],
      [{ ...billing, addition: '/3' }, 'Kerkstraat 12 bus 3'],
      [{ ...billing, addition: 'Bte 0301' }, 'Kerkstraat 12 bus 0301'],
      [{ ...billing, addition: '' }, 'Kerkstraat 12'],
      [{ ...nl, addition: 'A' }, 'Kerkstraat 12A'],
      [{ ...nl, addition: '2' }, 'Kerkstraat 12-2'],
      [{ ...nl, addition: '-2' }, 'Kerkstraat 12-2'],
      [{ ...nl, addition: '2-hoog' }, 'Kerkstraat 12-2-hoog'],
      [{ ...nl, addition: 'hs' }, 'Kerkstraat 12 hs'],
      // Order from before phase 14: everything in `street`.
      [{ ...billing, street: 'Oude Straat 5 bus 1', houseNumber: '', addition: '' }, 'Oude Straat 5 bus 1'],
    ];
    for (const [a, expected] of cases) expect(streetLine(a)).toBe(expected);
  });

  it('controleert de velden, met de fout bij het juiste veld', () => {
    const errorsOf = (over: Partial<Record<keyof Address, string>>) => {
      const r = addressSchema.safeParse({ ...billing, ...over });
      return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
    };
    expect(errorsOf({})).toEqual([]);
    expect(errorsOf({ addition: undefined })).toEqual([]);
    expect(errorsOf({ firstName: ' ' })).toEqual(['firstName']);
    expect(errorsOf({ lastName: '' })).toEqual(['lastName']);
    expect(errorsOf({ houseNumber: 'twaalf' })).toEqual(['houseNumber']);
    expect(errorsOf({ addition: 'x'.repeat(11) })).toEqual(['addition']);
    expect(errorsOf({ street: 'Kerkstraat 12' })).toEqual(['street']);
    expect(errorsOf({ street: 'Plein 1944' })).toEqual([]);
  });

  const input = (a: Address) => ({ orderNumber: 'TP-2026-00001', orderId: 'x', email: 'a@voorbeeld.test', phone: null, shippingAddress: a, items: [] });

  it('Gelato krijgt voornaam, achternaam en bus rechtstreeks uit de velden', () => {
    const sent = buildDraftOrderBody(input(billing)).shippingAddress;
    expect(sent).toMatchObject({ firstName: 'Jan', lastName: 'Van den Voorbeeld', addressLine1: 'Kerkstraat 12 bus 3' });
    expect(sent).not.toHaveProperty('addressLine2');
    expect(buildQuoteBody(input(billing)).recipient).toEqual(sent);
  });

  it('een te lange regel: de bus op addressLine2', () => {
    const long = { ...billing, street: 'Burgemeester Van Voorbeeldelaan', houseNumber: '123' };
    expect(buildDraftOrderBody(input(long)).shippingAddress).toMatchObject({ addressLine1: 'Burgemeester Van Voorbeeldelaan 123', addressLine2: 'bus 3' });
  });

  it('de bestelling bewaart beide namen en de volledige naam', async () => {
    const o = await newOrder();
    expect(o).toMatchObject({ firstName: 'Jan', lastName: 'Van den Voorbeeld', name: 'Jan Van den Voorbeeld' });
    expect(fullName(o.shippingAddress)).toBe('Jan Van den Voorbeeld');
  });

  it('migratie 0003: bestaande bestellingen krijgen voor- en achternaam, het adres leest hetzelfde', async () => {
    const pg = new PGlite();
    const run = async (n: string) => {
      const file = fs.readdirSync(MIGRATIONS_FOLDER).find((f) => f.startsWith(n))!;
      for (const s of fs.readFileSync(path.join(MIGRATIONS_FOLDER, file), 'utf8').split('--> statement-breakpoint')) await pg.exec(s);
    };
    for (const n of ['0000', '0001', '0002']) await run(n);
    const insert = (nr: string, name: string) =>
      pg.query(
        `INSERT INTO orders (number, access_token, email, name, billing_address, shipping_address, subtotal_cents, total_cents) VALUES ($1, 't', 'x@voorbeeld.test', $2, $3::jsonb, $3::jsonb, 1, 1)`,
        [nr, name, { name, street: 'Kerkstraat 12 bus 3', postalCode: '3500', city: 'Hasselt', country: 'BE' }],
      );
    await insert('1', 'Test van Persoon');
    await insert('2', 'Enkel');
    await run('0003');
    const r = await pg.query<{ name: string; first_name: string; last_name: string; billing_address: Address; shipping_address: Address }>('SELECT * FROM orders ORDER BY number');
    expect(r.rows[0]).toMatchObject({ name: 'Test van Persoon', first_name: 'Test van', last_name: 'Persoon' });
    expect(r.rows[1]).toMatchObject({ name: 'Enkel', first_name: 'Enkel', last_name: '' });
    for (const a of [r.rows[0]!.billing_address, r.rows[0]!.shipping_address]) {
      expect(a).toEqual({ firstName: 'Test van', lastName: 'Persoon', street: 'Kerkstraat 12 bus 3', houseNumber: '', addition: '', postalCode: '3500', city: 'Hasselt', country: 'BE' });
      expect(streetLine(a)).toBe('Kerkstraat 12 bus 3');
    }
    await pg.close();
  });
});

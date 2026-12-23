import { createHmac } from 'node:crypto';
import path from 'node:path';
import * as fontkit from 'fontkit';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { emailLog, orderEvents, orderItems, orders, payments, printJobs } from '@/db/schema';
import { PrintPanel } from '@/components/admin/PrintPanel';
import { parseEnv, resetEnvCache } from '@/lib/env';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { printProvider, printProviderFor } from '@/lib/integrations/print';
import { createPrintumoPrint, imageOrderIdOf, mockPrintumoProvider } from '@/lib/integrations/print/printumo';
import { mapPrintumoStatus, printumoCodes } from '@/lib/integrations/print/printumo-body';
import { findCodes, readCatalog } from '@/lib/integrations/print/printumo-catalog';
import { productKey } from '@/lib/integrations/print/products';
import type { PrintOrderInput } from '@/lib/integrations/print/types';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';
import { OrderBusyError, PLACING } from '@/lib/orders/service';
import { transition } from '@/lib/orders/transition';
import { checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { FORMATS, FRAMES } from '@/lib/pricing';
import { clearEstimateCache, estimateDelivery } from '@/lib/print/delivery';
import { FONT_FILES } from '@/lib/print/pdf';
import { gelatoLossWarning } from '@/lib/print/margin';
import { FAMILY_IN_FILE, renderPosterPng } from '@/lib/print/png';
import { NotPaidError, PrintFlowError, checkPrintumoOrders, confirmDraftOrder, createDraftOrder, generatePrintFile, handlePrinterWebhook, refreshPrintStatus } from '@/lib/print/service';
import { createTestOrder } from './helpers';

/** Printumo as a second printer, on the preview and on production (docs/opdrachten/printumo-*-2026-12-22.md). All answers are imitated. */
const KEY = 'nep-printumo-sleutel-123';
const PRINTUMO = { PRINT_PARTNER: 'printumo', PRINT_MODE: 'draft', PRINTUMO_API_KEY: KEY, PRINTUMO_SANDBOX: 'true' };
/** Everything the live shop needs for Printumo. The Gelato key stays, for the orders that are still there. */
const PRODUCTION = { VERCEL_ENV: 'production', PRINT_PARTNER: 'printumo', PRINTUMO_PRODUCTION: 'ja', PRINT_MODE: 'live', PRINTUMO_API_KEY: KEY, GELATO_API_KEY: 'nep-gelato-sleutel' };
const GELATO = { PRINT_PARTNER: 'gelato', PRINT_MODE: 'draft', GELATO_API_KEY: 'nep-gelato-sleutel' };

function use(vars: Record<string, string>) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  resetEnvCache();
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Imitates the printer; `answers` go by "METHOD path-prefix". Everything else fails the test. */
function mockFetch(answers: Record<string, () => Response | Promise<Response>>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const id = `${init?.method ?? 'GET'} ${String(url)}`;
    const hit = Object.keys(answers).find((k) => id.startsWith(k));
    if (!hit) throw new Error(`Onverwachte aanroep: ${id}`);
    return answers[hit]!();
  });
}
const API = 'https://printumo.com/api/v1';
const profiles = { [`GET ${API}/shipping_profiles`]: () => json({ success: true, data: [] }) };
/** Shape of the real answer to a sandbox order (TP-2026-00021, 23 December 2026). `id` is the image order, `order_id` the order. */
const imageOrder = (orderId: string | null, extra: object = {}) => ({
  data: { id: imageIdOf(orderId), status: 'completed', order_id: orderId, image_url: 'https://x.test/y.png', error_message: null, ...extra },
  message: 'Sandbox image order accepted',
  success: true,
});
/** A number per order id, like Printumo gives. */
const imageIds = new Map<string | null, number>();
const imageIdOf = (orderId: string | null) => imageIds.get(orderId) ?? imageIds.set(orderId, 1488 + imageIds.size).get(orderId)!;
const accepted = (id: string | null, extra: object = {}) => ({ [`POST ${API}/api_image_orders`]: () => json(imageOrder(id, extra), 202) });
const imageStatus = (id: string, extra: object = {}) => ({ [`GET ${API}/api_image_orders/${imageIdOf(id)}`]: () => json(imageOrder(id, extra)) });

/** GET /orders, shape of the real answer (23 December 2026). Every page after the given ones is empty. */
const listed = (id: string, status: string, extra: object = {}) => ({ id, status, source_type: 'SandboxOrder', line_items: [], ...extra });
const ordersList = (...pages: object[][]) => Object.fromEntries([1, 2, 3, 4].map((n) => [`GET ${API}/orders?page=${n}&per_page=250`, () => json({ success: true, data: pages[n - 1] ?? [] })]));
/** The own address of an order: a 404 for sandbox orders. */
const noAddress = { [`GET ${API}/orders/`]: () => json({ success: false, error: 'Not found' }, 404) };
const gets = (spy: ReturnType<typeof mockFetch>) => spy.mock.calls.map((c) => String(c[0]).replace(API, ''));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetEnvCache();
});

async function paidOrder() {
  const config = demoPosterConfig('half');
  const order = await createOrder(
    checkoutSchema.parse({
      design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'zwart' } },
      email: 'printumo@voorbeeld.test',
      billing: { firstName: 'Print', lastName: 'Klant', street: 'Drukstraat', houseNumber: '3', addition: '2', postalCode: '2000', city: 'Antwerpen', country: 'BE' },
      isGift: false,
      acceptTerms: true,
    }),
  );
  await startPayment(order.id);
  const [p] = await (await getDb()).select().from(payments).where(eq(payments.orderId, order.id));
  await setMockPaymentStatus(p!.molliePaymentId, 'paid');
  await processMolliePayment(p!.molliePaymentId);
  return order;
}
const orderOf = async (id: string) => (await (await getDb()).select().from(orders).where(eq(orders.id, id)))[0]!;
const jobsOf = async (id: string) => (await getDb()).select().from(printJobs).where(eq(printJobs.orderId, id)).orderBy(printJobs.createdAt);

const input = (key: string): PrintOrderInput => ({
  orderNumber: 'TP-2026-00001',
  orderId: 'x',
  email: 'a@voorbeeld.test',
  phone: null,
  shippingAddress: { firstName: 'A', lastName: 'B', street: 'Straat', houseNumber: '1', addition: '', postalCode: '1000', city: 'Brussel', country: 'BE' },
  items: [{ itemReferenceId: 'i', productKey: key, productUid: null, fileUrl: 'https://x.test/y.png', quantity: 1 }],
});

describe('keuze van de drukker', () => {
  it('is Gelato zolang er niets ingesteld is, en bij een onbekende waarde (met waarschuwing)', () => {
    expect(parseEnv({}).printPartner).toBe('gelato');
    const e = parseEnv({ PRINT_PARTNER: 'printuma', PRINT_MODE: 'live', GELATO_API_KEY: 'x' });
    expect(e.printPartner).toBe('gelato');
    expect(e.modes.print).toBe('live');
    expect(e.warnings.join()).toMatch(/PRINT_PARTNER is niet gelato of printumo/);
  });

  it('productie zonder exact PRINTUMO_PRODUCTION=ja blijft Gelato, met een waarschuwing', () => {
    for (const PRINTUMO_PRODUCTION of ['', 'JA', 'ja ', 'true', 'yes']) {
      const e = parseEnv({ ...PRODUCTION, PRINTUMO_PRODUCTION });
      expect(e.printPartner, PRINTUMO_PRODUCTION).toBe('gelato');
      expect(e.modes.print).toBe('live');
      expect(e.warnings.join()).toMatch(/PRINTUMO_PRODUCTION is niet exact "ja"/);
    }
    // The other half alone does nothing either.
    expect(parseEnv({ ...PRODUCTION, PRINT_PARTNER: '' }).printPartner).toBe('gelato');
  });

  it('productie met beide variabelen: Printumo, zonder waarschuwing over de drukker', () => {
    const e = parseEnv(PRODUCTION);
    expect(e).toMatchObject({ printPartner: 'printumo', modes: { print: 'live' }, printModes: { gelato: 'live', printumo: 'live' } });
    expect(e.warnings.join()).not.toMatch(/PRINT/);
  });

  it('PRINTUMO_SANDBOX op productie: Printumo geweigerd, ook om na te vragen', () => {
    for (const PRINTUMO_SANDBOX of ['true', 'false']) {
      const e = parseEnv({ ...PRODUCTION, PRINTUMO_SANDBOX });
      expect(e.printPartner).toBe('gelato');
      expect(e.printModes.printumo).toBe('mock');
      expect(e.warnings.join()).toMatch(/PRINTUMO_SANDBOX staat ingevuld op productie/);
    }
  });

  it('PRINTUMO_PRODUCTION=ja opent niets op de preview', () => {
    const e = parseEnv({ ...PRODUCTION, VERCEL_ENV: 'preview' });
    expect(e.modes.print).toBe('mock');
    expect(e.warnings.join()).toMatch(/PRINTUMO_SANDBOX=true ontbreekt/);
  });

  it('productie zonder sleutel of zonder PRINT_MODE=live: waarschuwing', () => {
    expect(parseEnv({ ...PRODUCTION, PRINTUMO_API_KEY: '' }).warnings.join()).toMatch(/PRINTUMO_API_KEY ontbreekt/);
    expect(parseEnv({ ...PRODUCTION, PRINT_MODE: 'draft' }).warnings.join()).toMatch(/kunnen niet bevestigd worden/);
  });

  it('Printumo werkt alleen met een sleutel én PRINTUMO_SANDBOX=true; anders dry-run met waarschuwing', () => {
    expect(parseEnv(PRINTUMO).modes.print).toBe('draft');
    expect(parseEnv({ ...PRINTUMO, PRINT_MODE: 'live' }).modes.print).toBe('live');
    for (const PRINT_MODE of ['draft', 'live']) expect(parseEnv({ ...PRINTUMO, PRINT_MODE, VERCEL_ENV: 'production' }).printModes.printumo).toBe('mock');
    for (const [change, warning] of [
      [{ PRINT_MODE: 'live', PRINTUMO_SANDBOX: '' }, /PRINTUMO_SANDBOX=true ontbreekt/],
      [{ PRINTUMO_API_KEY: '' }, /PRINTUMO_API_KEY ontbreekt/],
      [{ PRINTUMO_SANDBOX: '' }, /PRINTUMO_SANDBOX=true ontbreekt/],
      [{ PRINTUMO_SANDBOX: 'false' }, /PRINTUMO_SANDBOX=true ontbreekt/],
    ] as const) {
      // A Gelato key next to it changes nothing.
      const e = parseEnv({ ...PRINTUMO, GELATO_API_KEY: 'x', ...change });
      expect(e.modes.print).toBe('mock');
      expect(e.warnings.join()).toMatch(warning);
      expect(e.warnings.join()).not.toContain(KEY);
    }
    use({ ...PRINTUMO, PRINTUMO_SANDBOX: '' });
    expect(printProvider()).toMatchObject({ partner: 'printumo', mode: 'mock' });
  });
});

describe('productcodes', () => {
  const size = { '30x40': 63, '50x70': 62 };
  const framing = { geen: 2, zwart: 6, wit: 18, eiken: 14 };

  it('alle 8 combinaties in mat, staand en liggend met dezelfde code', () => {
    let n = 0;
    for (const format of Object.keys(FORMATS) as (keyof typeof size)[])
      for (const frame of Object.keys(FRAMES) as (keyof typeof framing)[]) {
        n++;
        for (const orientation of ['staand', 'liggend'] as const)
          expect(printumoCodes(productKey(format, 'mat', frame, orientation))).toEqual({
            print_type_id: 1,
            market_id: 3,
            passepartout_id: 1,
            size_id: size[format],
            framing_id: framing[frame],
          });
        expect(printumoCodes(productKey(format, 'zijdeglans', frame))).toEqual({ error: 'Printumo heeft geen zijdeglans' });
      }
    expect(n).toBe(8);
  });

  it('zijdeglans wordt geweigerd vóór elke aanroep, ook in dry-run', async () => {
    const spy = mockFetch({});
    for (const vars of [PRINTUMO, { ...PRINTUMO, PRINTUMO_API_KEY: '' }]) {
      use(vars);
      for (const call of [printProvider().quote(input('30x40-zijdeglans-wit')), printProvider().createDraft(input('30x40-zijdeglans-wit'))])
        expect(await call).toMatchObject({ ok: false, uncertain: false, error: 'Printumo heeft geen zijdeglans' });
    }
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('printbestand (PNG)', () => {
  it('heeft exact 300 dpi zonder afloop, staand en liggend', async () => {
    for (const [format, w, h] of [
      ['30x40', 3543, 4724],
      ['50x70', 5906, 8268],
    ] as const)
      for (const orientation of ['staand', 'liggend'] as const) {
        const { bytes } = await renderPosterPng({ ...demoPosterConfig('half', { profile: true }), orientation }, format, 'test');
        const b = Buffer.from(bytes);
        expect(b.subarray(1, 4).toString()).toBe('PNG');
        expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual(orientation === 'staand' ? [w, h] : [h, w]);
      }
  });

  it('vindt elk lettertype onder de naam in het bestand, met het juiste gewicht', () => {
    for (const [key, file] of Object.entries(FONT_FILES)) {
      const font = fontkit.openSync(path.join('public', 'fonts', file)) as unknown as {
        familyName: string;
        name: { records: { preferredFamily?: { en: string } } };
        'OS/2': { usWeightClass: number };
      };
      expect(font.name.records.preferredFamily?.en ?? font.familyName, file).toBe(FAMILY_IN_FILE[key as keyof typeof FONT_FILES]);
      expect(font['OS/2'].usWeightClass, file).toBe(Number(/\d+/.exec(file)![0]));
    }
  });
});

describe('Printumo-client', () => {
  const client = createPrintumoPrint(KEY);

  it('stuurt de order zoals afgesproken en geeft waarschuwingen door', async () => {
    use(PRINTUMO);
    const spy = mockFetch(accepted('sandbox-1', { warnings: ['lage resolutie'] }));
    const r = await client.createDraft({ ...input('50x70-mat-eik-liggend'), phone: '+32470000000' });
    expect(r).toMatchObject({ ok: true, externalId: 'sandbox-1', warnings: ['lage resolutie'] });
    const init = spy.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(init.body as string)).toEqual({
      line_items: [{ image_url: 'https://x.test/y.png', print_type_id: 1, size_id: 62, framing_id: 14, market_id: 3, passepartout_id: 1, quantity: 1 }],
      shipping_address: { email: 'a@voorbeeld.test', first_name: 'A', last_name: 'B', address1: 'Straat 1', city: 'Brussel', postcode: '1000', country_code: 'BE', phone_number: '+32470000000' },
    });
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it('time-out, 5xx en een onduidelijk antwoord zijn onzeker, telkens na één poging; een 4xx is een gewone fout', async () => {
    for (const [answer, uncertain] of [
      [() => Promise.reject(new Error(`timeout met Bearer ${KEY}`)), true],
      [() => json({ success: false, error: 'kapot' }, 503), true],
      [() => new Response('<html>', { status: 200 }), true],
      [() => json({ success: true, data: {} }, 202), true],
      [() => json({ success: false, error: 'size_id ongeldig', errors: ['x'] }, 422), false],
    ] as [() => Response | Promise<Response>, boolean][]) {
      const spy = mockFetch({ [`POST ${API}/api_image_orders`]: answer });
      const r = await client.createDraft(input('30x40-mat-zwart'));
      expect(r).toMatchObject({ ok: false, uncertain });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(r)).not.toContain(KEY);
      spy.mockRestore();
    }
  });

  it('webhook_url gaat mee bij een echte order, niet bij de sandbox en nooit met het bypass-geheim', async () => {
    const site = { NEXT_PUBLIC_SITE_URL: 'https://www.taper.be', VERCEL_AUTOMATION_BYPASS_SECRET: 'nep-bypass-geheim-1234567890' };
    const preview = { ...PRINTUMO, ...site, VERCEL_ENV: 'preview' };
    const url = 'https://www.taper.be/api/webhooks/printumo';
    for (const [vars, expected] of [
      [{ ...PRODUCTION, ...site }, url],
      [preview, undefined],
      [{ ...preview, PRINTUMO_SANDBOX: 'false' }, undefined],
      // Dry-run without PRINTUMO_SANDBOX: the bypass would be in the URL, so nothing goes along.
      [{ ...preview, PRINTUMO_SANDBOX: '' }, undefined],
      [{ NEXT_PUBLIC_SITE_URL: site.NEXT_PUBLIC_SITE_URL }, url],
    ] as const) {
      use(vars);
      const spy = mockFetch(accepted(vars === preview ? 'sandbox-wh' : '4712'));
      await client.createDraft(input('30x40-mat-zwart'));
      const body = JSON.parse(spy.mock.calls[0]![1]!.body as string);
      expect(body.webhook_url).toBe(expected);
      const dryRun = (await mockPrintumoProvider.createDraft(input('30x40-mat-zwart'))).request as { body: object };
      expect(dryRun.body).toEqual(body);
      expect(JSON.stringify([body, dryRun])).not.toMatch(/x-vercel-protection-bypass|nep-bypass/);
      spy.mockRestore();
    }
  });

  it('bevestigen kan nooit', async () => {
    await expect(client.confirmDraft('sandbox-1')).rejects.toThrow(/geen conceptorders/);
  });

  it('leest het order-id uit data.order_id; data.id is het nummer van de aanvraag', async () => {
    mockFetch(accepted('sandbox-echt'));
    const r = await client.createDraft(input('30x40-mat-zwart'));
    expect(r).toMatchObject({ ok: true, externalId: 'sandbox-echt', status: 'aanvaard', error: null });
    expect(imageOrderIdOf(r.response)).toBe(String(imageIdOf('sandbox-echt')));
    for (const other of [null, {}, { body: 'x' }, { body: { data: null } }, { body: { data: { order_id: 'x' } } }]) expect(imageOrderIdOf(other)).toBeNull();
  });

  it('aanvaard maar nog zonder order-id: onzeker, met de aanvraag in de melding', async () => {
    mockFetch(accepted(null, { status: 'pending' }));
    expect(await client.createDraft(input('30x40-mat-zwart'))).toMatchObject({ ok: false, uncertain: true, externalId: null, error: expect.stringContaining(`aanvraag ${imageIdOf(null)}`) });
  });

  it('status van een echte order: van zijn eigen adres, zonder de lijst', async () => {
    const spy = mockFetch({ [`GET ${API}/orders/4711`]: () => json({ success: true, data: { id: '4711', status: 'IN_TRANSIT', fulfillments: [{ tracking_url: null }, { tracking_url: 'https://track.test/1' }] } }) });
    expect(await client.getStatus('4711')).toMatchObject({ ok: true, externalId: '4711', status: 'IN_TRANSIT', trackingUrl: 'https://track.test/1' });
    expect(gets(spy)).toEqual(['/orders/4711']);
  });

  it('status van een sandbox-order: na een 404 uit de lijst, die zelf niet bewaard wordt', async () => {
    const spy = mockFetch({
      ...noAddress,
      ...ordersList([listed('sandbox-ander', 'DELIVERED', { email: 'iemand@anders.test' })], [listed('sandbox-1', 'IN_TRANSIT', { fulfillments: [{ tracking_url: 'https://track.test/1' }] })], [listed('sandbox-oud', 'PRINTED')]),
    });
    const r = await client.getStatus('sandbox-1');
    expect(r).toMatchObject({ ok: true, externalId: 'sandbox-1', status: 'IN_TRANSIT', trackingUrl: 'https://track.test/1', error: null });
    // Stops at the page where it was found.
    expect(gets(spy)).toEqual(['/orders/sandbox-1', '/orders?page=1&per_page=250', '/orders?page=2&per_page=250']);
    expect(JSON.stringify(r)).not.toMatch(/iemand@anders|sandbox-ander/);
  });

  it('zonder fulfillments in de lijst: gewoon geen track-en-trace', async () => {
    mockFetch({ ...noAddress, ...ordersList([listed('sandbox-1', 'UNFULFILLED')]) });
    expect(await client.getStatus('sandbox-1')).toMatchObject({ ok: true, status: 'UNFULFILLED', trackingUrl: null });
  });

  it('nergens gevonden: een duidelijke melding, na het einde van de lijst of na 4 pagina\'s', async () => {
    const other = [listed('sandbox-x', 'PRINTED')];
    for (const [pages, calls] of [
      [[other], 3],
      [[other, other, other, other], 5],
    ] as const) {
      const spy = mockFetch({ ...noAddress, ...ordersList(...pages) });
      expect(await client.getStatus('sandbox-1')).toMatchObject({ ok: false, uncertain: false, error: expect.stringMatching(/sandbox-1 niet gevonden bij Printumo.*lijst met de nieuwste orders/) });
      expect(spy).toHaveBeenCalledTimes(calls);
      spy.mockRestore();
    }
  });

  it('alleen een 404 leidt naar de lijst; een onleesbare lijst is een fout', async () => {
    const spy = mockFetch({ [`GET ${API}/orders/`]: () => json({ success: false }, 500) });
    expect(await client.getStatus('sandbox-1')).toMatchObject({ ok: false, error: 'HTTP 500' });
    expect(spy).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
    mockFetch({ ...noAddress, [`GET ${API}/orders?`]: () => json({ success: false }, 503) });
    expect(await client.getStatus('sandbox-1')).toMatchObject({ ok: false, error: expect.stringContaining('Orderlijst van Printumo niet gelezen: HTTP 503') });
  });

  it('vertaalt elke status uit de opdracht', () => {
    const table = {
      bij_drukker_concept: ['PENDING_PAYMENT', 'UNFULFILLED'],
      in_productie: ['PRINTING_SCHEDULED', 'PRINTING_STARTED', 'PRINTED'],
      verzonden: ['PARTIALLY_FULFILLED', 'IN_TRANSIT'],
      geleverd: ['DELIVERED'],
      drukker_onzeker: ['PRINTING_SCHEDULING_FAILED', 'PRINTING_ERRORED', 'CANCELLED', 'PRINTING_CANCELLED', 'failed'],
    };
    for (const [ours, theirs] of Object.entries(table)) for (const s of theirs) expect(mapPrintumoStatus(s), s).toBe(ours);
    for (const s of ['pending', 'processing', 'completed', 'IETS_NIEUWS', '', null]) expect(mapPrintumoStatus(s)).toBeNull();
  });
});

const posts = (spy: ReturnType<typeof mockFetch>) => spy.mock.calls.filter((c) => c[1]?.method === 'POST');
const mailsOf = async (id: string, type: 'verzonden' | 'intern_drukker_fout') =>
  (await getDb()).select().from(emailLog).where(and(eq(emailLog.orderId, id), eq(emailLog.type, type)));
const panel = async (id: string) => renderToStaticMarkup(createElement(PrintPanel, { order: await orderOf(id), jobs: await jobsOf(id) }));

/** Paid, print file made, waiting for the confirm button. */
async function waitingOrder() {
  const order = await paidOrder();
  await runAfterPaid(order.id);
  expect((await orderOf(order.id)).status).toBe('wacht_op_bevestiging');
  return order;
}

describe('bestelling bij Printumo', () => {
  it('na betaling gaat er niets naar Printumo; pas bij bevestigen één order; de sleutel staat nergens', async () => {
    use(PRINTUMO);
    const logs = (['log', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m));
    const spy = mockFetch({
      ...profiles,
      ...accepted('sandbox-77', { warnings: ['let op de rand'] }),
      ...noAddress,
      ...ordersList([listed('sandbox-77', 'PRINTED', { fulfillments: [] })]),
    });
    const order = await waitingOrder();
    expect(spy).not.toHaveBeenCalled();
    expect(await jobsOf(order.id)).toHaveLength(0);
    expect((await orderOf(order.id)).printFileKey).toMatch(/\.png$/);
    expect(await refreshPrintStatus(order.id, 'test')).toMatchObject({ ok: false });
    const before = await panel(order.id);
    for (const t of ['Printumo · sandbox', 'download PNG', 'Bevestigen en naar Printumo sturen', 'Er is nog niets naar Printumo gestuurd']) expect(before).toContain(t);
    expect(before).not.toContain('Gelato');

    expect(await confirmDraftOrder(order.id, 'beheer:test')).toMatchObject({ ok: true, message: expect.stringContaining('let op de rand') });
    expect((await orderOf(order.id)).status).toBe('in_productie');
    expect((await refreshPrintStatus(order.id, 'test')).ok).toBe(true);
    await expect(confirmDraftOrder(order.id, 'beheer:test')).rejects.toBeInstanceOf(PrintFlowError);
    expect(posts(spy)).toHaveLength(1);

    const jobs = await jobsOf(order.id);
    expect(jobs.map((j) => [j.partner, j.mode, j.action]).sort()).toEqual([
      ['printumo', 'draft', 'confirm'],
      ['printumo', 'draft', 'quote'],
      ['printumo', 'draft', 'status'],
    ]);
    const placed = jobs.find((j) => j.action === 'confirm')!;
    expect(placed).toMatchObject({ externalId: 'sandbox-77', status: 'aanvaard' });
    const body = (placed.request as { body: { line_items: { image_url: string }[]; shipping_address: object } }).body;
    expect(body.line_items[0]!.image_url).toMatch(/\.png\?exp=\d+&sig=/);
    expect(body.shipping_address).toMatchObject({ address1: 'Drukstraat 3 bus 2' });
    const events = await (await getDb()).select().from(orderEvents).where(eq(orderEvents.orderId, order.id));
    expect(JSON.stringify(events)).toContain('let op de rand');
    expect(JSON.stringify([jobs, events, logs.map((l) => l.mock.calls)])).not.toContain(KEY);
  });

  it('twee keer tegelijk bevestigen geeft één order', async () => {
    use({ ...PRINTUMO, PRINT_MODE: 'live' });
    const spy = mockFetch({ ...profiles, [`POST ${API}/api_image_orders`]: () => new Promise<Response>((r) => setTimeout(() => r(json(imageOrder('sandbox-2x'), 202)), 150)) });
    const order = await waitingOrder();
    const results = await Promise.allSettled([1, 2, 3].map(() => confirmDraftOrder(order.id, 'test')));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(posts(spy)).toHaveLength(1);
    expect((await orderOf(order.id)).status).toBe('in_productie');
  });

  it('annuleren vóór bevestigen: niets naar Printumo, en daarna kan bevestigen niet meer', async () => {
    use(PRINTUMO);
    const spy = mockFetch({});
    const order = await waitingOrder();
    await transition(order.id, 'geannuleerd', 'admin', { reason: 'test' });
    await expect(confirmDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
    expect(spy).not.toHaveBeenCalled();
  });

  it('annuleren kan niet terwijl de order net verstuurd wordt', async () => {
    use(PRINTUMO);
    let answer!: (r: Response) => void;
    const spy = mockFetch({ ...profiles, [`POST ${API}/api_image_orders`]: () => new Promise<Response>((r) => (answer = r)) });
    const order = await waitingOrder();
    const running = confirmDraftOrder(order.id, 'test');
    await vi.waitFor(() => expect(posts(spy)).toHaveLength(1));
    await expect(transition(order.id, 'geannuleerd', 'admin', { reason: 'test' })).rejects.toBeInstanceOf(OrderBusyError);
    answer(json(imageOrder('sandbox-busy'), 202));
    expect((await running).ok).toBe(true);
    expect((await orderOf(order.id)).status).toBe('in_productie');
  });

  it('een afgebroken poging wordt nooit opnieuw verstuurd: drukker onzeker en één interne mail', async () => {
    use(PRINTUMO);
    const spy = mockFetch({});
    const order = await waitingOrder();
    await (await getDb()).insert(printJobs).values({ orderId: order.id, partner: 'printumo', action: 'confirm', mode: 'draft', status: PLACING, createdAt: new Date(Date.now() - 11 * 60_000) });
    await expect(confirmDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(PrintFlowError);
    expect((await orderOf(order.id)).status).toBe('drukker_onzeker');
    expect(await mailsOf(order.id, 'intern_drukker_fout')).toHaveLength(1);
    expect(spy).not.toHaveBeenCalled();
  });

  it('een order-id zonder sandbox- is een alarm: drukker onzeker, interne mail, geen tweede poging', async () => {
    use(PRINTUMO);
    const spy = mockFetch({ ...profiles, ...accepted('12345') });
    const order = await waitingOrder();
    expect(await confirmDraftOrder(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringMatching(/begint niet met "sandbox-"/) });
    expect((await orderOf(order.id)).status).toBe('drukker_onzeker');
    expect((await jobsOf(order.id)).find((j) => j.action === 'confirm')).toMatchObject({ externalId: '12345' });
    expect(await mailsOf(order.id, 'intern_drukker_fout')).toHaveLength(1);
    await expect(confirmDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(PrintFlowError);
    expect(posts(spy)).toHaveLength(1);
  });

  it('time-out bij het versturen: drukker onzeker na één poging', async () => {
    use(PRINTUMO);
    const spy = mockFetch({ ...profiles, [`POST ${API}`]: () => Promise.reject(new Error('timeout')) });
    const order = await waitingOrder();
    expect((await confirmDraftOrder(order.id, 'test')).ok).toBe(false);
    expect((await orderOf(order.id)).status).toBe('drukker_onzeker');
    expect(posts(spy)).toHaveLength(1);
  });

  it('een duidelijke weigering: de bestelling blijft wachten en mag na een correctie opnieuw bevestigd worden', async () => {
    use(PRINTUMO);
    mockFetch({ ...profiles, [`POST ${API}`]: () => json({ success: false, error: 'postcode ongeldig' }, 422) });
    const order = await waitingOrder();
    expect(await confirmDraftOrder(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringContaining('postcode ongeldig') });
    expect((await orderOf(order.id)).status).toBe('wacht_op_bevestiging');
    vi.restoreAllMocks();
    // The shipping costs are only for the log: without them the order goes on.
    mockFetch({ [`GET ${API}/shipping_profiles`]: () => json({ success: false }, 500), ...accepted('sandbox-na') });
    expect((await confirmDraftOrder(order.id, 'test')).ok).toBe(true);
  });

  it('staat Gelato intussen aan, dan stuurt bevestigen niets', async () => {
    use(PRINTUMO);
    const spy = mockFetch({});
    const order = await waitingOrder();
    use(GELATO);
    await expect(confirmDraftOrder(order.id, 'test')).rejects.toThrow(/niet de actieve drukker/);
    expect(await panel(order.id)).toContain('Printumo is nu niet de actieve drukker');
    expect(spy).not.toHaveBeenCalled();
  });

  it('nieuwe bestelling met zijdeglans: geweigerd; een oude wordt nooit stilletjes mat gedrukt', async () => {
    use(PRINTUMO);
    const spy = mockFetch({});
    const config = demoPosterConfig('half');
    const design = (paper: string) => checkoutSchema.shape.design.safeParse({ config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper, frame: 'zwart' } });
    expect(design('mat').success).toBe(true);
    expect(design('zijdeglans').error?.issues[0]?.message).toMatch(/elke poster is mat/);

    const order = await paidOrder();
    await (await getDb()).update(orderItems).set({ paper: 'zijdeglans' }).where(eq(orderItems.orderId, order.id));
    await generatePrintFile(order.id, 'test');
    expect(await createDraftOrder(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringContaining('Printumo heeft geen zijdeglans') });
    expect(spy).not.toHaveBeenCalled();
    expect((await orderOf(order.id)).status).toBe('printbestand_klaar');
  });

  it('niet betaald: geen printbestand en geen aanroep', async () => {
    use(PRINTUMO);
    const spy = mockFetch({});
    const order = await createTestOrder('wacht_op_betaling');
    await expect(generatePrintFile(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
    await expect(createDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
    expect(spy).not.toHaveBeenCalled();
  });

  it('toont geen levertermijn van Printumo en vraagt er ook geen op', async () => {
    use(PRINTUMO);
    clearEstimateCache();
    const spy = mockFetch({});
    expect(await estimateDelivery({ format: '30x40', paper: 'mat', frame: 'geen', orientation: 'staand', country: 'BE', postalCode: '1000', city: 'Brussel' })).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('omschakelen met lopende bestellingen', () => {
  const G = 'https://order.gelatoapis.com/v4/orders';

  it('een Gelato-bestelling blijft bij Gelato navragen als Printumo actief is', async () => {
    use(GELATO);
    const spy = mockFetch({
      [`POST ${G}:quote`]: () => json({ quotes: [] }),
      [`POST ${G}`]: () => json({ id: 'gel-1', fulfillmentStatus: 'draft' }),
      [`GET ${G}/gel-1`]: () => json({ id: 'gel-1', fulfillmentStatus: 'in_production' }),
    });
    const order = await paidOrder();
    await runAfterPaid(order.id);
    expect(await orderOf(order.id)).toMatchObject({ status: 'bij_drukker_concept', printFileKey: expect.stringMatching(/\.pdf$/) });

    use({ ...PRINTUMO, GELATO_API_KEY: GELATO.GELATO_API_KEY });
    expect(printProvider().partner).toBe('printumo');
    await refreshPrintStatus(order.id, 'test');
    expect(String(spy.mock.calls.at(-1)![0])).toBe(`${G}/gel-1`);
    expect((await orderOf(order.id)).status).toBe('in_productie');
    expect((await jobsOf(order.id)).at(-1)).toMatchObject({ partner: 'gelato', mode: 'draft', action: 'status' });
  });

  it('zonder werkende koppeling voor die bestelling: een melding, geen verzonnen status', async () => {
    use(PRINTUMO);
    mockFetch({ ...profiles, ...accepted('sandbox-9') });
    const order = await waitingOrder();
    await confirmDraftOrder(order.id, 'test');
    use({ ...GELATO });
    expect(printProviderFor('printumo').mode).toBe('mock');
    expect(await refreshPrintStatus(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringContaining('Printumo') });
  });

  it('een PDF van vóór de omschakeling gaat niet naar Printumo', async () => {
    use(GELATO);
    const order = await paidOrder();
    await generatePrintFile(order.id, 'test');
    use(PRINTUMO);
    const spy = mockFetch({});
    await expect(createDraftOrder(order.id, 'test')).rejects.toThrow(/Printbestand opnieuw maken/);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('productie', () => {
  const G = 'https://order.gelatoapis.com/v4/orders';

  it('bevestigen plaatst een echte order; het beheer zegt dat het geld kost', async () => {
    use(PRINTUMO); // the fake payment does not exist on production
    const order = await waitingOrder();
    use(PRODUCTION);
    const spy = mockFetch({ ...profiles, ...accepted('98765') });
    const html = await panel(order.id);
    expect(html).toContain('Deze bestelling gaat naar <strong>Printumo</strong>');
    expect(html).toContain('Dit is een echte printorder en kost geld.');
    expect(html).not.toMatch(/sandbox/i);
    expect(await confirmDraftOrder(order.id, 'test')).toEqual({ ok: true, message: 'Order 98765 geplaatst bij Printumo.' });
    expect(posts(spy)).toHaveLength(1);
    expect((await orderOf(order.id)).status).toBe('in_productie');
    expect((await jobsOf(order.id)).find((j) => j.action === 'confirm')).toMatchObject({ externalId: '98765', mode: 'live' });
  });

  it('na de betaling gaat er ook op productie niets vanzelf naar Printumo', async () => {
    use(PRINTUMO);
    const order = await paidOrder();
    use(PRODUCTION);
    const spy = mockFetch({});
    await runAfterPaid(order.id);
    expect((await orderOf(order.id)).status).toBe('wacht_op_bevestiging');
    expect(spy).not.toHaveBeenCalled();
  });

  it('een sandbox-order wordt geweigerd: blijft wachten, melding en mail; met de juiste sleutel lukt het daarna', async () => {
    use(PRINTUMO);
    const order = await waitingOrder();
    use(PRODUCTION);
    mockFetch({ ...profiles, ...accepted('sandbox-5') });
    expect(await confirmDraftOrder(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringMatching(/is een sandbox-sleutel \(order sandbox-5\)/) });
    expect((await orderOf(order.id)).status).toBe('wacht_op_bevestiging');
    expect(await mailsOf(order.id, 'intern_drukker_fout')).toHaveLength(1);
    expect(await panel(order.id)).toContain('is een sandbox-sleutel');
    vi.restoreAllMocks();
    mockFetch({ ...profiles, ...accepted('555') });
    expect((await confirmDraftOrder(order.id, 'test')).ok).toBe(true);
  });

  it('de status van een sandbox-order wordt op productie niet opgehaald', async () => {
    const spy = mockFetch({});
    expect(await createPrintumoPrint(KEY, 'live', true).getStatus('sandbox-5')).toMatchObject({ ok: false, uncertain: false });
    expect(spy).not.toHaveBeenCalled();
  });

  it('zonder sleutel of met PRINT_MODE=draft kan je niet bevestigen: nooit een nep-order voor een betaalde bestelling', async () => {
    use(PRINTUMO);
    const order = await waitingOrder();
    const spy = mockFetch({});
    for (const change of [{ PRINTUMO_API_KEY: '' }, { PRINT_MODE: 'draft' }]) {
      use({ ...PRODUCTION, ...change });
      await expect(confirmDraftOrder(order.id, 'test')).rejects.toThrow(/alleen met PRINT_MODE=live en een Printumo-sleutel/);
    }
    expect((await orderOf(order.id)).status).toBe('wacht_op_bevestiging');
    expect(spy).not.toHaveBeenCalled();
  });

  it('een lopend Gelato-concept blijft bij Gelato: bevestigen en de webhook werken na de overstap', async () => {
    use(GELATO);
    const answers = {
      [`POST ${G}:quote`]: () => json({ quotes: [] }),
      [`POST ${G}`]: () => json({ id: 'gel-prod', fulfillmentStatus: 'draft' }),
      [`PATCH ${G}/gel-prod`]: () => json({ id: 'gel-prod', orderType: 'order' }),
      [`GET ${G}/gel-prod`]: () => json({ id: 'gel-prod', fulfillmentStatus: 'shipped' }),
    };
    const spy = mockFetch(answers);
    const order = await paidOrder();
    await runAfterPaid(order.id);
    // Also when the Printumo key is still missing: that is another printer.
    use({ ...PRODUCTION, PRINTUMO_API_KEY: '', GELATO_WEBHOOK_SECRET: 'webhookgeheim' });
    const html = await panel(order.id);
    expect(html).toContain('Gelato · live');
    expect(html).not.toContain('gaat naar <strong>');
    expect((await confirmDraftOrder(order.id, 'test')).ok).toBe(true);
    const { POST } = await import('@/app/api/webhooks/gelato/route');
    const hook = (token: string) => POST(new Request('http://localhost/api/webhooks/gelato', { method: 'POST', body: JSON.stringify({ orderId: 'gel-prod' }), headers: { 'x-taper-token': token } }));
    expect((await hook('fout')).status).toBe(401);
    expect((await hook('webhookgeheim')).status).toBe(200);
    expect((await orderOf(order.id)).status).toBe('verzonden');
    expect(spy.mock.calls.every((c) => String(c[0]).startsWith(G))).toBe(true);
  });

  it('nog niet verstuurd bij de overstap: het beheer noemt de nieuwe drukker en vraagt een nieuw printbestand', async () => {
    use(GELATO);
    const order = await paidOrder();
    await generatePrintFile(order.id, 'test');
    expect(await panel(order.id)).toContain('gaat naar <strong>Gelato</strong>');
    use(PRODUCTION);
    const spy = mockFetch({});
    const html = await panel(order.id);
    expect(html).toContain('gaat naar <strong>Printumo</strong>');
    expect(html).toContain('nog voor een andere drukker gemaakt');
    await generatePrintFile(order.id, 'test');
    expect((await createDraftOrder(order.id, 'test')).ok).toBe(true);
    expect((await orderOf(order.id)).status).toBe('wacht_op_bevestiging');
    expect(spy).not.toHaveBeenCalled();
  });

  it('terug naar Gelato: nieuwe orders naar Gelato, orders bij Printumo blijven opvolgbaar, een wachtende gaat niet meer naar Printumo', async () => {
    use(PRINTUMO);
    const sent = await waitingOrder();
    const waiting = await waitingOrder();
    use(PRODUCTION);
    mockFetch({
      ...profiles,
      ...accepted('4242'),
      [`GET ${API}/orders/4242`]: () => json({ success: true, data: { status: 'IN_TRANSIT', fulfillments: [] } }),
    });
    await confirmDraftOrder(sent.id, 'test');

    for (const off of [{ PRINT_PARTNER: '' }, { PRINTUMO_PRODUCTION: '' }]) {
      use({ ...PRODUCTION, ...off });
      expect(printProvider()).toMatchObject({ partner: 'gelato', mode: 'live' });
      expect((await refreshPrintStatus(sent.id, 'test')).ok).toBe(true);
      await expect(confirmDraftOrder(waiting.id, 'test')).rejects.toThrow(/niet de actieve drukker/);
      expect(await panel(waiting.id)).toContain('gaat naar <strong>Gelato</strong>');
    }
    expect((await orderOf(sent.id)).status).toBe('verzonden');

    // Put back, new print file, and it goes to Gelato.
    vi.restoreAllMocks();
    mockFetch({ [`POST ${G}:quote`]: () => json({ quotes: [] }), [`POST ${G}`]: () => json({ id: 'gel-terug', fulfillmentStatus: 'draft' }) });
    await transition(waiting.id, 'printbestand_klaar', 'admin', { reason: 'test' });
    await generatePrintFile(waiting.id, 'test');
    expect((await createDraftOrder(waiting.id, 'test')).ok).toBe(true);
    expect((await jobsOf(waiting.id)).at(-1)).toMatchObject({ partner: 'gelato', externalId: 'gel-terug' });
  });

  it('waarschuwt voor verlies op 50 × 70 ingelijst, alleen op productie met Gelato', () => {
    const gelato = parseEnv({ ...PRODUCTION, PRINT_PARTNER: 'gelato' });
    expect(gelatoLossWarning(gelato, 9900)).toMatch(/verlies je bij Gelato geld/);
    expect(gelatoLossWarning(gelato, 10500)).toBeNull();
    expect(gelatoLossWarning(gelato, 14900)).toBeNull();
    expect(gelatoLossWarning(parseEnv(PRODUCTION), 9900)).toBeNull();
    expect(gelatoLossWarning(parseEnv({ ...GELATO, VERCEL_ENV: 'preview' }), 9900)).toBeNull();
  });
});

describe('onzekere bestelling herstellen met het nummer van de aanvraag', () => {
  /** Exactly what TP-2026-00021 looks like in the database: accepted, order id not read. */
  async function lost(orderId: string, mode = 'draft') {
    const order = await waitingOrder();
    await (await getDb()).insert(printJobs).values({
      orderId: order.id,
      partner: 'printumo',
      action: 'confirm',
      mode,
      status: 'fout: onzeker',
      error: 'Printumo aanvaardde de order maar gaf geen order-id',
      request: {},
      response: { status: 202, body: imageOrder(orderId) },
    });
    await transition(order.id, 'drukker_onzeker', 'print', { reason: 'test' });
    return order;
  }
  const orderStatus = (...found: [id: string, status: string][]) => ({ ...noAddress, ...ordersList(found.map(([id, s]) => listed(id, s, { fulfillments: [{ tracking_url: 'https://track.test/h' }] }))) });
  const confirmOf = async (id: string) => (await jobsOf(id)).find((j) => j.action === 'confirm')!;

  it('status ophalen vindt het order-id en zet de bestelling goed, zonder nieuwe order', async () => {
    use(PRINTUMO);
    const spy = mockFetch({ ...imageStatus('sandbox-h1'), ...orderStatus(['sandbox-h1', 'PRINTED']) });
    const order = await lost('sandbox-h1');
    expect(await panel(order.id)).toContain('Status ophalen bij drukker');
    expect(await refreshPrintStatus(order.id, 'test')).toMatchObject({ ok: true, message: expect.stringContaining('Order sandbox-h1 teruggevonden') });
    expect((await orderOf(order.id)).status).toBe('in_productie');
    expect(await confirmOf(order.id)).toMatchObject({ externalId: 'sandbox-h1', status: 'aanvaard', error: null });
    expect((await refreshPrintStatus(order.id, 'test')).ok).toBe(true);
    expect(posts(spy)).toHaveLength(0);
  });

  it('is de poster al onderweg, dan komt de bestelling meteen op verzonden, met één mail', async () => {
    use(PRINTUMO);
    mockFetch({ ...imageStatus('sandbox-h2'), ...orderStatus(['sandbox-h2', 'IN_TRANSIT']) });
    const order = await lost('sandbox-h2');
    await refreshPrintStatus(order.id, 'test');
    expect(await orderOf(order.id)).toMatchObject({ status: 'verzonden', trackingUrl: 'https://track.test/h' });
    expect(await mailsOf(order.id, 'verzonden')).toHaveLength(1);
  });

  it('staat de order niet in de lijst, dan is de bestelling toch hersteld', async () => {
    use(PRINTUMO);
    mockFetch({ ...imageStatus('sandbox-h3'), ...noAddress, ...ordersList() });
    const order = await lost('sandbox-h3');
    expect(await refreshPrintStatus(order.id, 'test')).toMatchObject({ ok: true, message: expect.stringMatching(/teruggevonden.*Status ophalen mislukt: .*niet gevonden/) });
    expect((await orderOf(order.id)).status).toBe('in_productie');
  });

  it('blijft onzeker zonder order-id, bij een fout of met een order die geen sandbox-order is', async () => {
    use(PRINTUMO);
    const order = await lost('sandbox-h4');
    const url = `GET ${API}/api_image_orders/${imageIdOf('sandbox-h4')}`;
    for (const [answer, message] of [
      [() => json(imageOrder(null, { status: 'failed', error_message: 'afbeelding onleesbaar' })), /"failed": afbeelding onleesbaar/],
      [() => json({ success: false }, 500), /HTTP 500/],
      [() => json(imageOrder('12345')), /begint niet met "sandbox-"/],
    ] as [() => Response, RegExp][]) {
      const spy = mockFetch({ [url]: answer });
      expect(await refreshPrintStatus(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringMatching(message) });
      expect((await orderOf(order.id)).status).toBe('drukker_onzeker');
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    }
  });

  it('een sandbox-order telt ook zo niet op productie', async () => {
    use(PRINTUMO);
    const order = await lost('sandbox-h5', 'live');
    use(PRODUCTION);
    mockFetch(imageStatus('sandbox-h5'));
    expect(await refreshPrintStatus(order.id, 'test')).toMatchObject({ ok: false, message: expect.stringContaining('sandbox-sleutel') });
    expect((await orderOf(order.id)).status).toBe('drukker_onzeker');
  });

  it('een latere poging zonder antwoord wordt niet verward met de eerste', async () => {
    use(PRINTUMO);
    const order = await lost('sandbox-h6');
    await (await getDb()).insert(printJobs).values({ orderId: order.id, partner: 'printumo', action: 'confirm', mode: 'draft', status: 'fout: onzeker', error: 'timeout', createdAt: new Date(Date.now() + 1000) });
    const spy = mockFetch({});
    expect((await refreshPrintStatus(order.id, 'test')).ok).toBe(false);
    expect((await orderOf(order.id)).status).toBe('drukker_onzeker');
    expect(spy).not.toHaveBeenCalled();
  });

  it('ook de webhook (op het nummer van de aanvraag) en de dagelijkse controle herstellen', async () => {
    use(PRINTUMO);
    mockFetch({ ...imageStatus('sandbox-h7'), ...imageStatus('sandbox-h8'), ...orderStatus(['sandbox-h7', 'PRINTED'], ['sandbox-h8', 'PRINTED']) });
    const [a, b] = [await lost('sandbox-h7'), await lost('sandbox-h8')];
    expect(await handlePrinterWebhook(String(imageIdOf('sandbox-h7')), 'printumo')).toBe('verwerkt');
    expect((await orderOf(a.id)).status).toBe('in_productie');
    expect((await orderOf(b.id)).status).toBe('drukker_onzeker');
    await checkPrintumoOrders('test');
    expect((await orderOf(b.id)).status).toBe('in_productie');
  });
});

describe('webhook en dagelijkse controle', () => {
  const item = (id: string, s: string) => listed(id, s, { fulfillments: [{ tracking_url: 'https://track.test/9' }] });
  const status = (id: string, s: string) => ({ ...noAddress, ...ordersList([item(id, s)]) });
  const sign = (body: string, key = KEY) => createHmac('sha256', key).update(body).digest('hex');
  const hook = async (body: string, signature?: string) =>
    (await import('@/app/api/webhooks/printumo/route')).POST(new Request('http://localhost/api/webhooks/printumo', { method: 'POST', body, headers: signature ? { 'x-printumo-signature': signature } : {} }));

  async function placed(id: string, s = 'IN_TRANSIT') {
    const spy = mockFetch({ ...profiles, ...accepted(id), ...status(id, s) });
    const order = await waitingOrder();
    await confirmDraftOrder(order.id, 'test');
    spy.mockClear();
    return { order, spy };
  }

  it('zonder of met een foute handtekening: 401 en geen aanroep', async () => {
    use(PRINTUMO);
    const { order, spy } = await placed('sandbox-w1');
    const body = JSON.stringify(imageOrder('sandbox-w1'));
    for (const s of [undefined, 'fout', sign(body, 'andere-sleutel'), sign(`${body} `)]) expect((await hook(body, s)).status).toBe(401);
    // Not connected (sandbox setting on production, or no key): never accepted, also not with a correct signature.
    use({ ...PRINTUMO, VERCEL_ENV: 'production' });
    expect((await hook(body, sign(body))).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
    expect((await orderOf(order.id)).status).toBe('in_productie');
  });

  it('geldig: haalt zelf de status op; twee keer dezelfde melding geeft één mail', async () => {
    use(PRINTUMO);
    const { order } = await placed('sandbox-w2');
    // The payload itself says something else: it is not trusted.
    const body = JSON.stringify({ event: 'order.updated', data: { id: 'sandbox-w2', status: 'DELIVERED' } });
    for (let i = 0; i < 2; i++) expect((await hook(body, sign(body))).status).toBe(200);
    expect(await orderOf(order.id)).toMatchObject({ status: 'verzonden', trackingUrl: 'https://track.test/9' });
    const mails = await mailsOf(order.id, 'verzonden');
    expect(mails).toHaveLength(1);
    expect(mails[0]!.previewHtml).toContain('https://track.test/9');
  });

  it('verzonden in twee pakketten: twee meldingen met het nummer van de aanvraag, één mail', async () => {
    use(PRINTUMO);
    const { order } = await placed('sandbox-w4');
    const body = JSON.stringify(imageOrder('sandbox-w4').data);
    for (let i = 0; i < 2; i++) expect((await hook(body, sign(body))).status).toBe(200);
    expect((await orderOf(order.id)).status).toBe('verzonden');
    expect(await mailsOf(order.id, 'verzonden')).toHaveLength(1);
  });

  it('geldig maar met een onbekend id of onleesbare inhoud: alle open bestellingen worden nagekeken', async () => {
    use(PRINTUMO);
    const { order } = await placed('sandbox-w3');
    // Orders of other tests are open too; their calls fail here and may not stop the rest.
    expect((await hook('geen json', sign('geen json'))).status).toBe(200);
    expect((await orderOf(order.id)).status).toBe('verzonden');
  });

  it('de dagelijkse taak: met geheim, alleen open bestellingen bij Printumo, en zonder koppeling niets', async () => {
    use({ ...PRINTUMO, CRON_SECRET: 'geheim-voor-deze-test' });
    const { GET } = await import('@/app/api/cron/printumo/route');
    const call = (auth?: string) => GET(new Request('http://localhost/api/cron/printumo', { headers: auth ? { authorization: auth } : {} }));
    const db = await getDb();
    const done = await placed('sandbox-klaar');
    await db.update(orders).set({ status: 'geleverd' }).where(eq(orders.id, done.order.id));
    vi.restoreAllMocks();
    const gelato = await createTestOrder('in_productie');
    await db.insert(printJobs).values({ orderId: gelato.id, partner: 'gelato', action: 'draft', mode: 'draft', status: 'draft', externalId: 'gel-open' });
    const { order, spy } = await placed('sandbox-c1');

    for (const a of [undefined, 'Bearer fout']) expect((await call(a)).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
    const res = await call('Bearer geheim-voor-deze-test');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ checked: 1, skipped: 0 });
    expect((await orderOf(order.id)).status).toBe('verzonden');
    expect(await mailsOf(order.id, 'verzonden')).toHaveLength(1);
    const urls = spy.mock.calls.map((c) => String(c[0])).join();
    expect(urls).not.toContain('gel-open');
    expect(urls).not.toContain('sandbox-klaar');

    spy.mockClear();
    use({ ...PRINTUMO, VERCEL_ENV: 'production', CRON_SECRET: 'geheim-voor-deze-test' });
    expect(await (await call('Bearer geheim-voor-deze-test')).json()).toEqual({ checked: 0, failed: 0, skipped: 0 });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('dagelijkse controle met één lijst', () => {
  it('zoekt alle open bestellingen in één lijst; alleen wat er niet in staat, krijgt een eigen aanvraag', async () => {
    use(PRINTUMO);
    const db = await getDb();
    await db.update(orders).set({ status: 'geleverd' }); // nothing left of the other tests
    const ids = ['sandbox-l1', 'sandbox-l2', 'sandbox-l3'];
    const made = [];
    for (const id of ids) {
      mockFetch({ ...profiles, ...accepted(id) });
      const order = await waitingOrder();
      await confirmDraftOrder(order.id, 'test');
      made.push(order.id);
      vi.restoreAllMocks();
    }
    let spy = mockFetch({ ...noAddress, ...ordersList([listed('sandbox-l3', 'PRINTED'), listed('sandbox-l2', 'IN_TRANSIT')], [listed('sandbox-l1', 'IN_TRANSIT')]) });
    expect(await checkPrintumoOrders('test')).toEqual({ checked: 3, failed: 0, skipped: 0 });
    expect(gets(spy)).toEqual(['/orders?page=1&per_page=250', '/orders?page=2&per_page=250']);
    expect(await Promise.all(made.map(async (id) => (await orderOf(id)).status))).toEqual(['verzonden', 'verzonden', 'in_productie']);

    spy.mockRestore();
    spy = mockFetch({ ...noAddress, ...ordersList([listed('sandbox-l2', 'DELIVERED'), listed('sandbox-l3', 'PRINTED')]) });
    expect(await checkPrintumoOrders('test')).toEqual({ checked: 2, failed: 1, skipped: 0 });
    expect(gets(spy)).toEqual(['/orders?page=1&per_page=250', '/orders?page=2&per_page=250', '/orders/sandbox-l1']);

    // List down: no request per order.
    spy.mockRestore();
    spy = mockFetch({ [`GET ${API}/orders?`]: () => json({ success: false }, 500) });
    expect(await checkPrintumoOrders('test')).toEqual({ checked: 0, failed: 2, skipped: 0 });
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('codes nakijken (scripts/printumo-check.ts)', () => {
  it('vindt formaten en lijsten in het antwoord, alleen met GET en zonder de sleutel te tonen', async () => {
    const spy = mockFetch({ [`GET ${API}/sizes`]: () => json({ success: true, data: [{ id: 63, name: '30x40 cm' }], echo: KEY }) });
    const r = await readCatalog(KEY, '/sizes');
    expect(r.codes).toEqual([{ kind: 'size_id', id: '63', name: 'name: 30x40 cm' }]);
    expect(JSON.stringify(r)).not.toContain(KEY);
    expect(spy.mock.calls[0]![1]?.method ?? 'GET').toBe('GET');
    expect(findCodes({ data: { sizes: [{ id: 62, title: '50x70' }], framings: [{ id: 14, title: 'Oak Nature' }] } }, '/products').map((f) => `${f.kind} ${f.id}`)).toEqual(['size_id 62', 'framing_id 14']);
  });
});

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
import { createPrintumoPrint } from '@/lib/integrations/print/printumo';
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
import { FAMILY_IN_FILE, renderPosterPng } from '@/lib/print/png';
import { NotPaidError, PrintFlowError, confirmDraftOrder, createDraftOrder, generatePrintFile, refreshPrintStatus } from '@/lib/print/service';
import { createTestOrder } from './helpers';

/** Printumo as a second printer, preview only (docs/opdrachten/printumo-preview-2026-12-22.md). All answers are imitated. */
const KEY = 'nep-printumo-sleutel-123';
const PRINTUMO = { PRINT_PARTNER: 'printumo', PRINT_MODE: 'draft', PRINTUMO_API_KEY: KEY, PRINTUMO_SANDBOX: 'true' };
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
const accepted = (id: string, extra: object = {}) => ({ [`POST ${API}/api_image_orders`]: () => json({ success: true, data: { api_image_order_id: id, ...extra } }, 202) });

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

  it('productie negeert PRINT_PARTNER=printumo: Gelato blijft werken, Printumo kan zelfs niet nagevraagd worden', () => {
    const e = parseEnv({ ...PRINTUMO, PRINT_MODE: 'live', GELATO_API_KEY: 'x', VERCEL: '1', VERCEL_ENV: 'production' });
    expect(e.printPartner).toBe('gelato');
    expect(e.modes.print).toBe('live');
    expect(e.printModes.printumo).toBe('mock');
    expect(e.warnings.join()).toMatch(/genegeerd op productie/);
    expect(parseEnv({ ...PRINTUMO, VERCEL_ENV: 'production' }).printModes.printumo).toBe('mock');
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

  it('bevestigen kan nooit', async () => {
    await expect(client.confirmDraft('sandbox-1')).rejects.toThrow(/geen conceptorders/);
  });

  it('status: eerst de afbeeldingsorder, dan de order zelf met track-en-trace', async () => {
    mockFetch({
      [`GET ${API}/api_image_orders/sandbox-1`]: () => json({ success: true, data: { status: 'completed', order_id: 'o1' } }),
      [`GET ${API}/orders/o1`]: () => json({ success: true, data: { status: 'IN_TRANSIT', fulfillments: [{ tracking_url: null }, { tracking_url: 'https://track.test/1' }] } }),
    });
    expect(await client.getStatus('sandbox-1')).toMatchObject({ ok: true, status: 'IN_TRANSIT', trackingUrl: 'https://track.test/1' });
    vi.restoreAllMocks();
    mockFetch({ [`GET ${API}/api_image_orders/sandbox-2`]: () => json({ success: true, data: { status: 'pending', order_id: null } }) });
    expect(await client.getStatus('sandbox-2')).toMatchObject({ ok: true, status: 'pending', trackingUrl: null });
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
      [`GET ${API}/api_image_orders/sandbox-77`]: () => json({ success: true, data: { status: 'completed', order_id: 'o77' } }),
      [`GET ${API}/orders/o77`]: () => json({ success: true, data: { status: 'PRINTED', fulfillments: [] } }),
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
    const spy = mockFetch({ ...profiles, [`POST ${API}/api_image_orders`]: () => new Promise<Response>((r) => setTimeout(() => r(json({ success: true, data: { api_image_order_id: 'sandbox-2x' } }, 202)), 150)) });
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
    answer(json({ success: true, data: { api_image_order_id: 'sandbox-busy' } }, 202));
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

describe('webhook en dagelijkse controle', () => {
  const status = (id: string, s: string) => ({
    [`GET ${API}/api_image_orders/${id}`]: () => json({ success: true, data: { status: 'completed', order_id: `o-${id}` } }),
    [`GET ${API}/orders/o-${id}`]: () => json({ success: true, data: { status: s, fulfillments: [{ tracking_url: 'https://track.test/9' }] } }),
  });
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
    const body = JSON.stringify({ data: { api_image_order_id: 'sandbox-w1' } });
    for (const s of [undefined, 'fout', sign(body, 'andere-sleutel'), sign(`${body} `)]) expect((await hook(body, s)).status).toBe(401);
    // Not connected (production, or no key): never accepted, also not with a correct signature.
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

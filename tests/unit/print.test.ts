import { afterEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { emailLog, orderItems, orders, payments, printJobs } from '@/db/schema';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';
import { checkoutSchema } from '@/lib/orders/validation';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { renderPosterPdf } from '@/lib/print/pdf';
import { NotPaidError, PrintFlowError, confirmDraftOrder, createDraftOrder, generatePrintFile, refreshPrintStatus, simulatePrinterStatus, handlePrinterWebhook } from '@/lib/print/service';
import { createGelatoPrint } from '@/lib/integrations/print/live';
import { GELATO_PRODUCT_UIDS } from '@/lib/integrations/print/products';
import { buildDraftOrderBody } from '@/lib/integrations/print/gelato-body';
import { createTestOrder } from './helpers';

const MM = 72 / 25.4;

async function paidOrder(frame: 'geen' | 'zwart' | 'eiken' = 'zwart', format: '30x40' | '50x70' = '30x40') {
  const config = demoPosterConfig('half');
  const data = checkoutSchema.parse({
    design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format, paper: 'mat', frame } },
    email: 'print@voorbeeld.test',
    billing: { firstName: 'Print', lastName: 'Klant', street: 'Drukstraat', houseNumber: '3', addition: '', postalCode: '2000', city: 'Antwerpen', country: 'BE' },
    isGift: false,
    acceptTerms: true,
  });
  const order = await createOrder(data);
  await startPayment(order.id);
  const db = await getDb();
  const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));
  await setMockPaymentStatus(p!.molliePaymentId, 'paid');
  await processMolliePayment(p!.molliePaymentId);
  return order;
}

async function jobsOf(orderId: string) {
  const db = await getDb();
  return db.select().from(printJobs).where(eq(printJobs.orderId, orderId));
}

async function statusOf(id: string) {
  const db = await getDb();
  return (await db.select().from(orders).where(eq(orders.id, id)))[0]!.status;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('printbestand (PDF)', () => {
  it('heeft het exacte formaat plus 4 mm afloop, ingesloten lettertypes en geen rasterbeelden', async () => {
    for (const [format, w, h] of [
      ['30x40', 300, 400],
      ['50x70', 500, 700],
    ] as const) {
      const pdf = await renderPosterPdf(demoPosterConfig('half', { profile: true }), format, 4, 'test');
      expect(pdf.widthPt).toBeCloseTo((w + 8) * MM, 3);
      expect(pdf.heightPt).toBeCloseTo((h + 8) * MM, 3);
      const text = Buffer.from(pdf.bytes).toString('latin1');
      expect(text.startsWith('%PDF-')).toBe(true);
      const box = text.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)!;
      expect(Number(box[1])).toBeCloseTo((w + 8) * MM, 1);
      expect(Number(box[2])).toBeCloseTo((h + 8) * MM, 1);
      expect(text).toContain('/FontFile2');
      expect(text).toMatch(/\/BaseFont \/[A-Z]+\+Inter/);
      expect(text).not.toContain('/Subtype /Image');
    }
  });

  it('de seed-bestelling levert een PDF en status printbestand_klaar', async () => {
    const order = await paidOrder();
    const r = await generatePrintFile(order.id, 'test');
    expect(r.bytes).toBeGreaterThan(10_000);
    expect(await statusOf(order.id)).toBe('printbestand_klaar');
  });
});

describe('nooit naar de drukker zonder betaling', () => {
  it('elke drukker-functie weigert een niet-betaalde bestelling en logt geen aanroep', async () => {
    for (const status of ['concept', 'wacht_op_betaling', 'betaling_mislukt', 'verlopen', 'geannuleerd', 'terugbetaald'] as const) {
      const order = await createTestOrder(status);
      await expect(generatePrintFile(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
      await expect(createDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
      await expect(confirmDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
      await expect(refreshPrintStatus(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
      await expect(simulatePrinterStatus(order.id, 'shipped', 'test')).rejects.toBeInstanceOf(NotPaidError);
      expect(await jobsOf(order.id)).toHaveLength(0);
    }
  });

  it('een betaald-status zonder echte Mollie-betaling is niet genoeg', async () => {
    const order = await createTestOrder('printbestand_klaar');
    await expect(createDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(NotPaidError);
    expect(await jobsOf(order.id)).toHaveLength(0);
  });
});

describe('Gelato dry-run', () => {
  it('na betaling: printbestand → offerte → volledige conceptorder in de log, niets verstuurd', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const order = await paidOrder();
    await runAfterPaid(order.id);
    expect(await statusOf(order.id)).toBe('bij_drukker_concept');
    const jobs = await jobsOf(order.id);
    expect(jobs.map((j) => j.action)).toEqual(['quote', 'draft']);
    const draft = jobs.find((j) => j.action === 'draft')!;
    expect(draft.mode).toBe('mock');
    const req = draft.request as { method: string; url: string; dryRun: boolean; body: ReturnType<typeof buildDraftOrderBody> };
    expect(req).toMatchObject({ method: 'POST', url: 'https://order.gelatoapis.com/v4/orders', dryRun: true });
    expect(req.body).toMatchObject({
      orderType: 'draft',
      orderReferenceId: order.number,
      customerReferenceId: order.id,
      currency: 'EUR',
      shippingAddress: { firstName: 'Print', lastName: 'Klant', addressLine1: 'Drukstraat 3', city: 'Antwerpen', postCode: '2000', country: 'BE', email: 'print@voorbeeld.test' },
    });
    expect(req.body.items).toHaveLength(1);
    expect(req.body.items[0]!.productUid).toBe(GELATO_PRODUCT_UIDS['30x40-mat-zwart']);
    expect(req.body.items[0]!.files[0]!.url).toMatch(/\/api\/bestanden\/bestellingen\/.+\.pdf\?exp=\d+&sig=/);
    expect(JSON.stringify(jobs)).not.toMatch(/X-API-KEY/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('een bestaande bestelling met zijdeglans: printbestand en status blijven werken, met de juiste Gelato-code', async () => {
    const order = await paidOrder('eiken', '50x70');
    // Ordered before 22 December 2026, when zijdeglans was still for sale.
    await (await getDb()).update(orderItems).set({ paper: 'zijdeglans' }).where(eq(orderItems.orderId, order.id));
    await runAfterPaid(order.id);
    expect(await statusOf(order.id)).toBe('bij_drukker_concept');
    const draft = (await jobsOf(order.id)).find((j) => j.action === 'draft')!;
    const uid = (draft.request as { body: ReturnType<typeof buildDraftOrderBody> }).body.items[0]!.productUid;
    // "Premium Semi-Glossy Paper Wooden Framed Poster", Ready-to-hang, eik = Wood (natural-wood).
    expect(uid).toBe(GELATO_PRODUCT_UIDS['50x70-zijdeglans-eik']);
    expect(uid).toMatch(/^frame_and_poster_mounted_product_frs_500x700-mm_frc_natural-wood_.*_pt_200-gsm-coated-silk_/);
    await simulatePrinterStatus(order.id, 'shipped', 'test');
    expect(await statusOf(order.id)).toBe('verzonden');
  });

  it('bevestigen kan niet in nepmodus', async () => {
    const order = await paidOrder();
    await runAfterPaid(order.id);
    await expect(confirmDraftOrder(order.id, 'test')).rejects.toBeInstanceOf(PrintFlowError);
    expect((await jobsOf(order.id)).some((j) => j.action === 'confirm')).toBe(false);
  });

  it('gesimuleerde verzending: status verzonden, track-en-trace en één verzonden-mail', async () => {
    const order = await paidOrder();
    await runAfterPaid(order.id);
    await simulatePrinterStatus(order.id, 'shipped', 'test');
    expect(await statusOf(order.id)).toBe('verzonden');
    const db = await getDb();
    const mails = await db.select().from(emailLog).where(and(eq(emailLog.orderId, order.id), eq(emailLog.type, 'verzonden')));
    expect(mails).toHaveLength(1);
    expect(mails[0]!.previewHtml).toContain(`https://example.test/track/${order.number}`);
    await simulatePrinterStatus(order.id, 'shipped', 'test');
    expect(await db.select().from(emailLog).where(and(eq(emailLog.orderId, order.id), eq(emailLog.type, 'verzonden')))).toHaveLength(1);
  });

  it('onbekende Gelato-webhook doet niets', async () => {
    expect(await handlePrinterWebhook('bestaat-niet')).toBe('onbekend');
    expect(await handlePrinterWebhook('../../etc')).toBe('onbekend');
  });
});

describe('Gelato live-client', () => {
  it('weigert te versturen zolang een product-UID TODO is (geen netwerk)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const client = createGelatoPrint('nep-sleutel', 'draft');
    const r = await client.createDraft({
      orderNumber: 'TP-2026-00001',
      orderId: 'x',
      email: 'a@voorbeeld.test',
      phone: null,
      shippingAddress: { firstName: 'A', lastName: 'B', street: 'Straat', houseNumber: '1', addition: '', postalCode: '1000', city: 'Brussel', country: 'BE' },
      items: [{ itemReferenceId: 'i', productKey: '30x40-mat-geen-lijst', productUid: null, fileUrl: 'https://x/y.pdf', quantity: 1 }],
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/TODO/);
    expect(fetchSpy).not.toHaveBeenCalled();
    await expect(client.confirmDraft('abc')).rejects.toThrow(/PRINT_MODE=live/);
  });

  it('een time-out wordt "onzeker" en nooit opnieuw geprobeerd', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('The operation was aborted due to timeout'));
    const client = createGelatoPrint('nep-sleutel', 'live');
    const r = await client.confirmDraft('abc');
    expect(r).toMatchObject({ ok: false, uncertain: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r.request)).not.toContain('nep-sleutel');
  });

  it('een onzekere fout zet de bestelling op drukker_onzeker en stuurt een interne mail', async () => {
    const order = await paidOrder();
    await generatePrintFile(order.id, 'test');
    vi.resetModules();
    vi.doMock('@/lib/integrations/print', async (original) => ({
      ...(await original<typeof import('@/lib/integrations/print')>()),
      printProvider: () => ({
        partner: 'gelato',
        mode: 'draft',
        quote: async () => ({ ok: true, request: {}, response: {}, externalId: null, status: 'ok', trackingUrl: null, error: null, uncertain: false }),
        createDraft: async () => ({ ok: false, request: {}, response: null, externalId: null, status: 'onzeker', trackingUrl: null, error: 'time-out', uncertain: true }),
        confirmDraft: async () => {
          throw new Error('nee');
        },
        getStatus: async () => {
          throw new Error('nee');
        },
      }),
    }));
    const svc = await import('@/lib/print/service');
    const r = await svc.createDraftOrder(order.id, 'test');
    expect(r.ok).toBe(false);
    vi.doUnmock('@/lib/integrations/print');
    expect(await statusOf(order.id)).toBe('drukker_onzeker');
    const db = await getDb();
    expect(await db.select().from(emailLog).where(and(eq(emailLog.orderId, order.id), eq(emailLog.type, 'intern_drukker_fout')))).toHaveLength(1);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { discountCodes, emailLog, mockPayments, orderEvents, orders, payments, printJobs } from '@/db/schema';
import { listOrders } from '@/lib/admin/queries';
import { CODE_ALPHABET, DISCOUNT_MESSAGES, applyDiscount, normalizeCode, productProblem } from '@/lib/discount';
import { parseEnv, resetEnvCache } from '@/lib/env';
import { setMockPaymentStatus, mockPaymentsProvider } from '@/lib/integrations/payments/mock';
import { canPayAgain, createOrder, startPayment } from '@/lib/orders/checkout';
import { DiscountError, brusselsDate, checkCodeForVisitor, codeProblem, codeStatus, createCode, disableCode, randomCode } from '@/lib/orders/discount';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';
import { transition } from '@/lib/orders/transition';
import { checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { confirmDraftOrder } from '@/lib/print/service';
import { priceBreakdown, type Frame } from '@/lib/pricing';
import { indexingAllowed } from '@/lib/seo';
import { claimPurchaseEvent } from '@/lib/tracking/service';

/** Phase 16: personal discount codes (€ 1 for one poster without a frame), and every Gelato order stays a draft. */
const LABEL = 'Testernaam';
const FAR = '2099-12-31';
const newCode = async (expiresOn = FAR) => (await createCode(LABEL, expiresOn, 'beheer:test')).code;

function checkout(discountCode: string, product: { format?: '30x40' | '50x70'; paper?: 'mat' | 'zijdeglans'; frame?: Frame } = {}) {
  const config = demoPosterConfig('half');
  return checkoutSchema.parse({
    design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'geen', ...product } },
    email: 'tester@voorbeeld.test',
    billing: { firstName: 'Test', lastName: 'Persoon', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
    isGift: false,
    discountCode,
    acceptTerms: true,
  });
}

async function row(code: string) {
  const [r] = await (await getDb()).select().from(discountCodes).where(eq(discountCodes.code, code));
  return r!;
}
const statusOfCode = async (code: string) => codeStatus(await row(code));
async function latestPayment(orderId: string) {
  const all = await (await getDb()).select().from(payments).where(eq(payments.orderId, orderId)).orderBy(payments.createdAt);
  return all.at(-1)!;
}
async function finish(orderId: string, status: 'paid' | 'failed' | 'expired' | 'canceled') {
  const p = await latestPayment(orderId);
  await setMockPaymentStatus(p.molliePaymentId, status);
  return processMolliePayment(p.molliePaymentId);
}
const reason = (r: string) => expect.objectContaining({ name: 'DiscountError', reason: r });

const touched: string[] = [];
function setEnv(vars: Record<string, string>) {
  Object.assign(process.env, vars);
  touched.push(...Object.keys(vars));
  resetEnvCache();
}
afterEach(() => {
  for (const k of touched.splice(0)) delete process.env[k];
  resetEnvCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('berekening', () => {
  it('het totaal wordt altijd € 1, de volle prijs blijft zichtbaar', () => {
    for (const format of ['30x40', '50x70'] as const)
      for (const paper of ['mat', 'zijdeglans'] as const)
        for (const country of ['BE', 'NL'] as const) {
          const full = priceBreakdown({ format, paper, frame: 'geen' }, country);
          const d = applyDiscount(full);
          expect(d.totalCents).toBe(100);
          expect(d.discountCents).toBe(full.totalCents - 100);
          expect(d.lines).toEqual(full.lines);
          expect(d.subtotalCents).toBe(full.subtotalCents);
        }
  });

  it('ook met verzendkosten is het totaal € 1; een bedrag onder € 1 wordt nooit hoger', () => {
    expect(applyDiscount({ lines: [], subtotalCents: 3900, shippingCents: 695, totalCents: 4595 })).toMatchObject({ discountCents: 4495, totalCents: 100 });
    expect(applyDiscount({ lines: [], subtotalCents: 50, shippingCents: 0, totalCents: 50 })).toMatchObject({ discountCents: 0, totalCents: 50 });
  });

  it('alleen zonder lijst en alleen voor één poster', () => {
    expect(productProblem({ frame: 'geen' })).toBeNull();
    for (const frame of ['zwart', 'eiken', 'wit'] as const) expect(productProblem({ frame })).toBe('lijst');
    expect(productProblem({ frame: 'geen' }, 2)).toBe('aantal');
  });
});

describe('de code zelf', () => {
  it('leesbaar en willekeurig: geen 0, O, 1, I of L', () => {
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
    const codes = new Set(Array.from({ length: 500 }, randomCode));
    expect(codes.size).toBe(500);
    for (const c of codes) {
      expect(c).toMatch(/^TAPER-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
      expect(normalizeCode(c)).toBe(c);
    }
  });

  it('hoofdletters, spaties en streepjes maken niet uit', () => {
    for (const s of ['taper-7kq4-m9xd', ' TAPER 7KQ4 M9XD ', 'Taper7kq4m9xd']) expect(normalizeCode(s)).toBe('TAPER-7KQ4-M9XD');
    for (const s of ['', '7KQ4-M9XD', 'TAPER-7KQ4', 'TAPER-7KQ0-M9XD', "'; drop table orders;--"]) expect(normalizeCode(s)).toBeNull();
  });

  it('een dag telt in Belgische tijd, tot en met de vervaldatum', () => {
    expect(brusselsDate(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12-31');
    expect(brusselsDate(new Date('2026-12-31T23:01:00Z'))).toBe('2027-01-01');
    const c = { usedAt: null, disabledAt: null, orderId: null, expiresOn: '2026-12-31' };
    expect(codeStatus(c, new Date('2026-12-31T22:59:00Z'))).toBe('ongebruikt');
    expect(codeStatus(c, new Date('2026-12-31T23:01:00Z'))).toBe('verlopen');
  });
});

describe('weigeren', () => {
  it('onbekend, verlopen, uitgeschakeld en met lijst: geen bestelling, nooit stilletjes de volle prijs', async () => {
    const db = await getDb();
    const before = (await db.select().from(orders)).length;
    await expect(createOrder(checkout('TAPER-2222-3333'))).rejects.toEqual(reason('onbekend'));
    await expect(createOrder(checkout('zomaar iets'))).rejects.toEqual(reason('onbekend'));
    await expect(createOrder(checkout(await newCode('2020-01-01')))).rejects.toEqual(reason('verlopen'));
    const off = await newCode();
    expect(await disableCode((await row(off)).id)).toBe(true);
    await expect(createOrder(checkout(off))).rejects.toEqual(reason('uitgeschakeld'));
    const ok = await newCode();
    await expect(createOrder(checkout(ok, { frame: 'zwart' }))).rejects.toEqual(reason('lijst'));
    expect(await statusOfCode(ok)).toBe('ongebruikt');
    expect(await db.select().from(orders)).toHaveLength(before);
  });

  it('elke reden heeft een eigen melding, zonder excuses', () => {
    const all = Object.values(DISCOUNT_MESSAGES);
    expect(new Set(all).size).toBe(all.length);
    expect(all.join(' ')).not.toMatch(/sorry|helaas|excus|jammer/i);
  });

  it('na 10 foute codes per uur stopt het, voor die bezoeker alleen; een juiste code telt niet mee', async () => {
    const good = await newCode();
    for (let i = 0; i < 15; i++) expect(await checkCodeForVisitor(good, 'geen', '203.0.113.1')).toBeNull();
    // A valid code on a framed poster is not a guess either.
    for (let i = 0; i < 15; i++) expect(await checkCodeForVisitor(good, 'zwart', '203.0.113.1')).toBe(DISCOUNT_MESSAGES.lijst);
    for (let i = 0; i < 10; i++) expect(await checkCodeForVisitor('TAPER-2222-2222', 'geen', '203.0.113.1')).toBe(DISCOUNT_MESSAGES.onbekend);
    expect(await checkCodeForVisitor('TAPER-2222-2222', 'geen', '203.0.113.1')).toMatch(/Te veel foute codes/);
    expect(await checkCodeForVisitor(good, 'geen', '203.0.113.1')).toMatch(/Te veel foute codes/);
    expect(await checkCodeForVisitor(good, 'geen', '203.0.113.2')).toBeNull();
  });
});

describe('bestellen en betalen met een code', () => {
  it('€ 1 bij Mollie, volle prijs en korting bewaard; betaald = gebruikt, en niet nog eens', async () => {
    const code = await newCode();
    const order = await createOrder(checkout(code.toLowerCase(), { format: '50x70', paper: 'zijdeglans' }));
    expect(order).toMatchObject({ discountCode: code, subtotalCents: 4900, discountCents: 4800, totalCents: 100 });
    expect(await statusOfCode(code)).toBe('in_gebruik');
    await startPayment(order.id);
    const p = await latestPayment(order.id);
    expect(p.amountCents).toBe(100);
    const [mollie] = await (await getDb()).select().from(mockPayments).where(eq(mockPayments.id, p.molliePaymentId));
    expect(mollie).toMatchObject({ amountValue: '1.00', amountCurrency: 'EUR', description: `Taper bestelling ${order.number} (49,00 euro - 48,00 euro korting)` });

    await expect(createOrder(checkout(code))).rejects.toEqual(reason('in_gebruik'));
    expect((await finish(order.id, 'paid')).outcome).toBe('verwerkt');
    expect(await row(code)).toMatchObject({ orderId: order.id, usedAt: expect.any(Date) });
    await expect(createOrder(checkout(code))).rejects.toEqual(reason('gebruikt'));
    expect(await disableCode((await row(code)).id)).toBe(false);

    // Cancelling a paid order does not give the code back.
    await transition(order.id, 'geannuleerd', 'admin', { reason: 'test' });
    expect(await statusOfCode(code)).toBe('gebruikt');
  });

  it('mail: volle prijs, korting en totaal; de naam van de tester staat er nergens in', async () => {
    const code = await newCode();
    const order = await createOrder(checkout(code));
    await startPayment(order.id);
    await finish(order.id, 'paid');
    const db = await getDb();
    const mails = await db.select().from(emailLog).where(eq(emailLog.orderId, order.id));
    const text = mails.find((m) => m.type === 'bestelbevestiging')!.previewText!.replace(/\s+/g, ' ');
    expect(text).toContain('Poster 30 × 40 cm: € 39');
    expect(text).toContain(`Kortingscode ${code}: -€ 38`);
    expect(text).toContain('Totaal (incl. btw): € 1');
    expect(JSON.stringify(mails)).not.toContain(LABEL);
    expect(JSON.stringify(await db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)))).not.toContain(LABEL);
    // Admin overview: there it is shown.
    expect((await listOrders({ q: order.number }))[0]).toMatchObject({ discountCode: code, tester: LABEL, status: 'betaald' });
  });

  it.each(['failed', 'expired', 'canceled'] as const)('betaling %s: de code komt vrij en werkt weer, ook met "opnieuw betalen"', async (status) => {
    const code = await newCode();
    const order = await createOrder(checkout(code));
    await startPayment(order.id);
    await finish(order.id, status);
    expect(await row(code)).toMatchObject({ orderId: null, usedAt: null });
    expect(await statusOfCode(code)).toBe('ongebruikt');
    const [o] = await (await getDb()).select().from(orders).where(eq(orders.id, order.id));
    expect(await canPayAgain(o!)).toBe(true);
    await startPayment(order.id);
    expect(await row(code)).toMatchObject({ orderId: order.id });
    await finish(order.id, 'paid');
    expect(await statusOfCode(code)).toBe('gebruikt');
  });

  it('opnieuw betalen lukt niet als de code intussen voor een andere bestelling dient', async () => {
    const code = await newCode();
    const first = await createOrder(checkout(code));
    await startPayment(first.id);
    await finish(first.id, 'failed');
    const second = await createOrder(checkout(code));
    await startPayment(second.id);
    await expect(startPayment(first.id)).rejects.toEqual(reason('in_gebruik'));
    expect(await row(code)).toMatchObject({ orderId: second.id });
    await finish(second.id, 'paid');
    await expect(startPayment(first.id)).rejects.toEqual(reason('gebruikt'));
  });

  it('annuleren in het beheer geeft de code vrij; uitschakelen tijdens een betaling houdt die betaling niet tegen', async () => {
    const a = await newCode();
    const order = await createOrder(checkout(a));
    await startPayment(order.id);
    await transition(order.id, 'geannuleerd', 'admin', { reason: 'test' });
    expect(await statusOfCode(a)).toBe('ongebruikt');

    const b = await newCode();
    const running = await createOrder(checkout(b));
    await startPayment(running.id);
    await disableCode((await row(b)).id);
    expect((await finish(running.id, 'paid')).outcome).toBe('verwerkt');
    expect(await statusOfCode(b)).toBe('gebruikt');
  });

  it('Mollie geeft een fout bij het starten: de code komt vrij', async () => {
    const code = await newCode();
    const order = await createOrder(checkout(code));
    vi.spyOn(mockPaymentsProvider, 'createPayment').mockRejectedValueOnce(new Error('Mollie onbereikbaar'));
    await expect(startPayment(order.id)).rejects.toThrow('Mollie onbereikbaar');
    expect(await statusOfCode(code)).toBe('ongebruikt');
  });

  it('een tweede klik op betalen geeft de code van een lopende betaling niet vrij', async () => {
    const code = await newCode();
    const order = await createOrder(checkout(code));
    await startPayment(order.id);
    await expect(startPayment(order.id)).rejects.toThrow();
    expect(await row(code)).toMatchObject({ orderId: order.id });
  });

  it('dubbel gebruik: van vijf gelijktijdige bestellingen met dezelfde code lukt er precies één', async () => {
    const code = await newCode();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => createOrder(checkout(code))));
    const won = results.filter((r) => r.status === 'fulfilled');
    expect(won).toHaveLength(1);
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(DiscountError);
    const withCode = await (await getDb()).select().from(orders).where(eq(orders.discountCode, code));
    expect(withCode).toHaveLength(1);
    expect(await codeProblem(code)).toBe('in_gebruik');
  });

  it('dubbel gebruik: twee mislukte bestellingen die tegelijk opnieuw betalen, één lukt', async () => {
    const code = await newCode();
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const o = await createOrder(checkout(code));
      await startPayment(o.id);
      await finish(o.id, 'failed');
      ids.push(o.id);
    }
    const results = await Promise.allSettled(ids.map((id) => startPayment(id)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('zonder code verandert er niets', async () => {
    const order = await createOrder(checkout(''));
    expect(order).toMatchObject({ discountCode: null, discountCents: 0, totalCents: 3900 });
  });

  it('meting: het echt betaalde bedrag, zonder de code', async () => {
    const code = await newCode();
    const order = await createOrder(checkout(code));
    await startPayment(order.id);
    await finish(order.id, 'paid');
    const e = await claimPurchaseEvent(order.id, true);
    expect(e).toMatchObject({ subtotalCents: 100, items: [{ unitPriceCents: 100 }] });
    expect(JSON.stringify(e)).not.toContain(code);
  });
});

describe('Gelato: elke bestelling blijft een concept, ook als alles live staat', () => {
  // Invented test values, not keys.
  const LIVE = { SHOP_MODE: 'live', PAYMENTS_MODE: 'live', MOLLIE_API_KEY: 'live_voorbeeld', PRINT_MODE: 'live', GELATO_API_KEY: 'nep-sleutel' };

  it.each([
    ['volle prijs', false],
    ['met kortingscode', true],
  ])('%s: na de betaling alleen een offerte en een concept; bevestigen pas met de knop', async (_name, withCode) => {
    const order = await createOrder(checkout(withCode ? await newCode() : ''));
    await startPayment(order.id);
    await finish(order.id, 'paid');

    setEnv(LIVE);
    expect(parseEnv(LIVE).modes).toMatchObject({ shop: 'live', payments: 'live', print: 'live' });
    const calls: { method: string; url: string; body: { orderType?: string } | null }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ method: init.method!, url: String(url), body: init.body ? JSON.parse(String(init.body)) : null });
      return Response.json({ id: 'gelato-1', orderType: 'draft', fulfillmentStatus: 'draft' });
    });
    await runAfterPaid(order.id);
    await runAfterPaid(order.id); // a repeated webhook changes nothing
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual(['POST /v4/orders:quote', 'POST /v4/orders']);
    expect(calls[1]!.body!.orderType).toBe('draft');
    const db = await getDb();
    const [o] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(o!.status).toBe('bij_drukker_concept');
    expect(await db.select().from(printJobs).where(and(eq(printJobs.orderId, order.id), eq(printJobs.action, 'confirm')))).toHaveLength(0);

    // The button in /beheer is what makes it a real order.
    await confirmDraftOrder(order.id, 'beheer:test');
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', body: { orderType: 'order' } });
  });

  it('bevestigen wordt nergens anders aangeroepen dan achter de knop in het beheer', () => {
    const callers: string[] = [];
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name);
        if (f.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f.name) && /confirmDraft(Order)?\(/.test(fs.readFileSync(p, 'utf8'))) callers.push(p);
      }
    };
    for (const d of ['app', 'lib', 'components', 'scripts']) walk(d);
    expect(callers.sort()).toEqual(['app/beheer/actions.ts', 'lib/integrations/print/live.ts', 'lib/integrations/print/mock.ts', 'lib/integrations/print/printumo.ts', 'lib/integrations/print/types.ts', 'lib/print/service.ts']);
  });
});

describe('soft launch', () => {
  it('winkel live werkt alleen met echte betalingen, en blijft voor zoekmachines dicht', () => {
    expect(parseEnv({ SHOP_MODE: 'live', PAYMENTS_MODE: 'test', MOLLIE_API_KEY: 'test_voorbeeld' }).modes.shop).toBe('test');
    const live = parseEnv({ SHOP_MODE: 'live', PAYMENTS_MODE: 'live', MOLLIE_API_KEY: 'live_voorbeeld' });
    expect(live.modes.shop).toBe('live');
    expect(indexingAllowed(live)).toBe(false);
  });
});

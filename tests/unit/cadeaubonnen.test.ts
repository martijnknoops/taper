import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {
  emailLog,
  giftCardMoves,
  giftCards,
  mockPayments,
  orderEvents,
  orders,
  payments,
  printJobs,
  type GiftCard,
} from '@/db/schema';
import {
  GIFT_CARD_MESSAGES,
  addMonths,
  amountProblem,
  applyGiftCard,
  lastSendDate,
  looksLikeGiftCode,
  normalizeGiftCode,
  validityText,
} from '@/lib/gift-card';
import { normalizeCode } from '@/lib/discount';
import { EURO_1 } from './fixtures';
import { correctGiftCard, disableGiftCard, parseCorrection, setGiftCardRecipient } from '@/lib/gift-cards/admin';
import { checkGiftCardForVisitor, giftCardStatus, heldByOrder } from '@/lib/gift-cards/ledger';
import { isPaidCard, sendDueGiftCards, sendGiftCard } from '@/lib/gift-cards/mails';
import { renderGiftCardPdf } from '@/lib/gift-cards/pdf';
import { createGiftCard, findGiftCardForBuyer, startGiftCardPayment } from '@/lib/gift-cards/purchase';
import { resetEnvCache } from '@/lib/env';
import { mockEmailProvider } from '@/lib/integrations/email/mock';
import { mockPaymentsProvider, setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { brusselsDate, checkCodeForVisitor, createCode, randomCode } from '@/lib/orders/discount';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';
import { canTransition } from '@/lib/orders/status';
import { transition } from '@/lib/orders/transition';
import { checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { NotPaidError, assertPrintable } from '@/lib/print/service';
import { formatEuro, priceBreakdown } from '@/lib/pricing';
import { defaultSettings } from '@/lib/settings/schema';
import { OrderStopError, saveSetting } from '@/lib/settings/service';

/** Phase 18: buying a gift card and paying with it. The amounts here are test values, not a decision. */
const MIN = 1000;
const MAX = 50000;
const PRICE = priceBreakdown({ format: '30x40', paper: 'mat', frame: 'geen' }, 'BE').totalCents;
const today = brusselsDate();
const dayFromNow = (n: number) => brusselsDate(new Date(Date.now() + n * 86_400_000));

const purchase = (over: Record<string, unknown> = {}) => ({
  amountCents: 5000,
  buyerFirstName: 'Test',
  buyerLastName: 'Koper',
  buyerEmail: 'koper@voorbeeld.test',
  recipientFirstName: 'Lotte',
  recipientLastName: 'Ontvanger',
  message: 'Geniet ervan',
  sendTo: 'koper',
  acceptTerms: true,
  ...over,
});
const toRecipient = (sendOn: string) =>
  purchase({ sendTo: 'ontvanger', recipientEmail: 'ontvanger@voorbeeld.test', sendOn });

async function reload(id: string): Promise<GiftCard> {
  const [c] = await (await getDb()).select().from(giftCards).where(eq(giftCards.id, id));
  return c!;
}
async function started(over: Record<string, unknown> = {}) {
  const res = await createGiftCard(purchase(over));
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  await startGiftCardPayment(res.card.id);
  return reload(res.card.id);
}
/** Buys a card with the given amount and pays for it. */
async function paidCard(over: Record<string, unknown> = {}) {
  const c = await started(over);
  await setMockPaymentStatus(c.molliePaymentId!, 'paid');
  await processMolliePayment(c.molliePaymentId!);
  const card = await reload(c.id);
  if (!isPaidCard(card)) throw new Error('geen code');
  return card;
}
const moves = async (id: string) =>
  (await getDb()).select().from(giftCardMoves).where(eq(giftCardMoves.giftCardId, id)).orderBy(giftCardMoves.createdAt);
const mailsOf = async (id: string) =>
  (await getDb()).select().from(emailLog).where(eq(emailLog.giftCardId, id)).orderBy(emailLog.createdAt);

function checkout(discountCode: string, over: Record<string, unknown> = {}) {
  const config = demoPosterConfig('half');
  return checkoutSchema.parse({
    design: {
      config: { ...config, route: { ...config.route, demo: false } },
      product: { format: '30x40', paper: 'mat', frame: 'geen' },
    },
    email: 'sporter@voorbeeld.test',
    billing: {
      firstName: 'Test',
      lastName: 'Persoon',
      street: 'Voorbeeldstraat',
      houseNumber: '5',
      addition: '',
      postalCode: '9000',
      city: 'Gent',
      country: 'BE',
    },
    isGift: false,
    discountCode,
    acceptTerms: true,
    ...over,
  });
}
const orderRow = async (id: string) => (await (await getDb()).select().from(orders).where(eq(orders.id, id)))[0]!;
const paymentsOf = async (id: string) =>
  (await getDb()).select().from(payments).where(eq(payments.orderId, id)).orderBy(payments.createdAt);
async function finish(orderId: string, status: 'paid' | 'failed' | 'expired' | 'canceled') {
  const p = (await paymentsOf(orderId)).at(-1)!;
  await setMockPaymentStatus(p.molliePaymentId, status);
  return processMolliePayment(p.molliePaymentId);
}
const refused = (reason: string) => expect.objectContaining({ name: 'GiftCardError', reason });

beforeEach(async () => {
  await saveSetting('cadeaubon', { minCents: MIN, maxCents: MAX, validMonths: 24 }, 'test');
});
afterEach(async () => {
  vi.restoreAllMocks();
  // Whatever a test did: the balance of every card is the sum of its log, and never below zero.
  const r = await (
    await getDb()
  ).execute(
    sql`SELECT c.id FROM gift_cards c LEFT JOIN gift_card_moves m ON m.gift_card_id = c.id GROUP BY c.id HAVING c.balance_cents <> coalesce(sum(m.amount_cents), 0) OR c.balance_cents < 0`,
  );
  expect(r.rows).toEqual([]);
});

describe('regels', () => {
  it('de code is leesbaar, herkenbaar en nooit ook een kortingscode', () => {
    for (let i = 0; i < 200; i++) {
      const c = randomCode('TAPER-BON');
      expect(c).toMatch(/^TAPER-BON-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
      expect(normalizeGiftCode(c)).toBe(c);
      expect(normalizeGiftCode(c.toLowerCase().replaceAll('-', ' '))).toBe(c);
      expect(looksLikeGiftCode(c)).toBe(true);
      expect(normalizeCode(c)).toBeNull();
      expect(looksLikeGiftCode(randomCode())).toBe(false);
    }
  });

  it('maanden optellen blijft binnen de maand', () => {
    expect(addMonths('2026-12-17', 12)).toBe('2027-12-17');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
    expect(lastSendDate('2026-12-17', 12)).toBe('2027-03-17');
    expect(lastSendDate('2026-12-17', 1) <= '2027-01-17').toBe(true);
  });

  it('bedrag: hele euro, binnen minimum en maximum', () => {
    const limits = { minCents: MIN, maxCents: MAX };
    for (const ok of [MIN, 5500, MAX]) expect(amountProblem(ok, limits)).toBeNull();
    for (const bad of [0, MIN - 100, MAX + 100, 2550, -5000, Number.NaN])
      expect(amountProblem(bad, limits)).not.toBeNull();
  });

  it('de bon dekt nooit meer dan de prijs of het saldo', () => {
    const price = { subtotalCents: 3900, shippingCents: 0, totalCents: 3900, lines: [] };
    expect(applyGiftCard(price, 2500)).toMatchObject({ giftCardCents: 2500, totalCents: 1400 });
    expect(applyGiftCard(price, 3900)).toMatchObject({ giftCardCents: 3900, totalCents: 0 });
    expect(applyGiftCard(price, 10000)).toMatchObject({ giftCardCents: 3900, totalCents: 0 });
  });

  it('standaard 2 jaar geldig, en de teksten volgen de instelling', () => {
    expect(defaultSettings().cadeaubon.validMonths).toBe(24);
    expect([24, 12, 18, 1].map(validityText)).toEqual(['2 jaar', '1 jaar', '18 maanden', '1 maand']);
  });

  it('correctie lezen', () => {
    expect(parseCorrection('10')).toBe(1000);
    expect(parseCorrection('-5,50')).toBe(-550);
    expect(parseCorrection('+0,5')).toBe(50);
    for (const bad of ['', 'tien', '1.000,00', '1e5', '--5']) expect(parseCorrection(bad)).toBeNull();
  });
});

describe('kopen', () => {
  it('zonder minimum en maximum is de bon niet te koop', async () => {
    await saveSetting('cadeaubon', { minCents: null, maxCents: null, validMonths: 24 }, 'test');
    await expect(createGiftCard(purchase())).rejects.toThrow('niet te koop');
    expect((await saveSetting('cadeaubon', { minCents: 1000, maxCents: null, validMonths: 24 }, 'test')).ok).toBe(
      false,
    );
    expect((await saveSetting('cadeaubon', { minCents: 5000, maxCents: 1000, validMonths: 24 }, 'test')).ok).toBe(
      false,
    );
    expect((await saveSetting('cadeaubon', { minCents: 1000, maxCents: 5000, validMonths: 0 }, 'test')).ok).toBe(false);
  });

  it('de bestelstop geldt ook voor cadeaubonnen', async () => {
    await saveSetting('bestelstop', { enabled: true, message: '' }, 'test');
    try {
      await expect(createGiftCard(purchase())).rejects.toBeInstanceOf(OrderStopError);
    } finally {
      await saveSetting('bestelstop', { enabled: false, message: '' }, 'test');
    }
  });

  it('weigert foute invoer', async () => {
    const errors = async (over: Record<string, unknown>) => {
      const r = await createGiftCard(purchase(over));
      return r.ok ? [] : Object.keys(r.errors);
    };
    expect(await errors({ amountCents: MIN - 100 })).toEqual(['amountCents']);
    expect(await errors({ amountCents: MAX + 100 })).toEqual(['amountCents']);
    expect(await errors({ buyerEmail: 'geen adres', recipientFirstName: '  ' })).toEqual(
      expect.arrayContaining(['buyerEmail', 'recipientFirstName']),
    );
    expect(await errors({ message: 'x'.repeat(91) })).toEqual(['message']);
    expect(await errors({ acceptTerms: false })).toEqual(['acceptTerms']);
    expect(await errors({ sendTo: 'ontvanger' })).toEqual(expect.arrayContaining(['recipientEmail', 'sendOn']));
    for (const bad of [dayFromNow(-1), '2099-01-01']) expect(await errors(toRecipient(bad))).toEqual(['sendOn']);
    expect(await errors(toRecipient(lastSendDate(today, 24)))).toEqual([]);
  });

  it('na de betaling: code, vervaldatum, saldo, logboek en één mail met PDF naar de koper', async () => {
    const send = vi.spyOn(mockEmailProvider, 'send');
    const c = await started();
    expect(c).toMatchObject({ code: null, balanceCents: 0, expiresOn: null });
    expect(await mailsOf(c.id)).toHaveLength(0);
    await setMockPaymentStatus(c.molliePaymentId!, 'paid');
    expect((await processMolliePayment(c.molliePaymentId!)).outcome).toBe('verwerkt');
    expect((await processMolliePayment(c.molliePaymentId!)).outcome).toBe('ongewijzigd'); // same webhook again

    const after = await reload(c.id);
    expect(after.code).toMatch(/^TAPER-BON-/);
    expect(after).toMatchObject({ balanceCents: 5000, expiresOn: addMonths(today, 24), paymentStatus: 'paid' });
    expect(giftCardStatus(after)).toBe('actief');
    expect((await moves(c.id)).map((m) => [m.type, m.amountCents])).toEqual([['aankoop', 5000]]);
    expect((await mailsOf(c.id)).map((m) => [m.type, m.recipient])).toEqual([['cadeaubon', 'koper@voorbeeld.test']]);
    const sent = send.mock.calls.map(([m]) => m).find((m) => m.attachments?.length)!;
    expect(sent.attachments![0]).toMatchObject({ filename: 'cadeaubon-taper.pdf', contentType: 'application/pdf' });
    expect(Buffer.from(sent.attachments![0]!.content).subarray(0, 5).toString()).toBe('%PDF-');
    expect(sent.text).toContain(after.code);
  });

  it('betaling mislukt: geen code, geen mail; opnieuw betalen kan', async () => {
    const c = await started();
    await expect(startGiftCardPayment(c.id)).rejects.toThrow(); // the first one still runs
    await setMockPaymentStatus(c.molliePaymentId!, 'failed');
    await processMolliePayment(c.molliePaymentId!);
    expect(await reload(c.id)).toMatchObject({ code: null, balanceCents: 0, paymentStatus: 'failed' });
    expect(await mailsOf(c.id)).toHaveLength(0);
    await startGiftCardPayment(c.id);
    const again = await reload(c.id);
    expect(again.molliePaymentId).not.toBe(c.molliePaymentId);
    await setMockPaymentStatus(again.molliePaymentId!, 'paid');
    await processMolliePayment(again.molliePaymentId!);
    expect((await reload(c.id)).code).not.toBeNull();
    await expect(startGiftCardPayment(c.id)).rejects.toThrow(); // never twice
  });

  it('bedrag of kenmerk klopt niet: geen code', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = await started();
    const real = (await mockPaymentsProvider.getPayment(c.molliePaymentId!))!;
    const answer = { ...real, status: 'paid' as const };
    for (const wrong of [
      { ...answer, amount: { value: '1.00', currency: 'EUR' } },
      { ...answer, amount: { ...answer.amount, currency: 'USD' } },
      { ...answer, metadata: { giftCardId: 'een-andere' } },
      { ...answer, metadata: { orderId: c.id } },
    ]) {
      vi.spyOn(mockPaymentsProvider, 'getPayment').mockResolvedValueOnce(wrong as never);
      expect((await processMolliePayment(c.molliePaymentId!)).outcome).toBe('afwijking');
    }
    expect((await reload(c.id)).code).toBeNull();
  });

  it('de statuspagina opent alleen met de juiste toegangscode', async () => {
    const c = await started();
    expect((await findGiftCardForBuyer(c.id, c.accessToken))?.id).toBe(c.id);
    expect(await findGiftCardForBuyer(c.id, 'fout')).toBeNull();
    expect(await findGiftCardForBuyer("' or 1=1", c.accessToken)).toBeNull();
  });

  it('de PDF werkt ook met lange namen en tekens die het lettertype niet kent', async () => {
    const pdf = await renderGiftCardPdf(
      {
        amountCents: 1_000_000,
        buyerFirstName: 'W'.repeat(50),
        recipientFirstName: 'M'.repeat(50),
        message: `${'W'.repeat(80)} 🎉🏃`,
        code: 'TAPER-BON-WWWW-MMMM',
        expiresOn: '2027-12-17',
      },
      'https://www.taper.be',
    );
    expect(
      Buffer.from(pdf)
        .toString('latin1')
        .match(/\/Type \/Page\b/g),
    ).toHaveLength(1);
  });
});

describe('gepland versturen', () => {
  it('op een latere dag: koper krijgt nu een bevestiging zonder code, de ontvanger de bon pas op die dag', async () => {
    const c = await paidCard(toRecipient(dayFromNow(5)));
    const first = await mailsOf(c.id);
    expect(first.map((m) => [m.type, m.recipient])).toEqual([['cadeaubon_gepland', 'koper@voorbeeld.test']]);
    expect(first[0]!.previewHtml).not.toContain(c.code);
    await sendDueGiftCards();
    expect(await mailsOf(c.id)).toHaveLength(1);

    await (
      await getDb()
    )
      .update(giftCards)
      .set({ sendOn: dayFromNow(-1) })
      .where(eq(giftCards.id, c.id)); // a day the task missed
    expect(await sendDueGiftCards()).toEqual({ sent: 1, failed: 0 });
    expect(await sendDueGiftCards()).toEqual({ sent: 0, failed: 0 });
    const all = await mailsOf(c.id);
    expect(all.map((m) => [m.type, m.recipient])).toContainEqual(['cadeaubon', 'ontvanger@voorbeeld.test']);
    expect(all).toHaveLength(2);
    expect((await reload(c.id)).sentAt).not.toBeNull();
  });

  it('vandaag: meteen na de betaling', async () => {
    const c = await paidCard(toRecipient(today));
    expect((await mailsOf(c.id)).map((m) => m.type).sort()).toEqual(['cadeaubon', 'cadeaubon_gepland']);
  });

  it('twee taken tegelijk sturen één mail; een uitgeschakelde of onbetaalde bon vertrekt niet', async () => {
    const c = await paidCard(toRecipient(dayFromNow(5)));
    const off = await paidCard(toRecipient(dayFromNow(5)));
    const unpaid = await started(toRecipient(dayFromNow(5)));
    await disableGiftCard(off.id);
    await (await getDb()).update(giftCards).set({ sendOn: today });
    await Promise.all([sendDueGiftCards(), sendDueGiftCards()]);
    expect((await mailsOf(c.id)).filter((m) => m.type === 'cadeaubon')).toHaveLength(1);
    expect((await mailsOf(off.id)).filter((m) => m.type === 'cadeaubon')).toHaveLength(0);
    expect(await mailsOf(unpaid.id)).toHaveLength(0);
  });

  it('mislukte mail: blijft zichtbaar als niet verstuurd, en kan via het beheer opnieuw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = await paidCard(toRecipient(dayFromNow(5)));
    await (await getDb()).update(giftCards).set({ sendOn: today }).where(eq(giftCards.id, c.id));
    vi.spyOn(mockEmailProvider, 'send').mockRejectedValueOnce(new Error('maildienst plat'));
    expect(await sendDueGiftCards()).toEqual({ sent: 0, failed: 1 });
    expect((await reload(c.id)).sentAt).toBeNull();
    await setGiftCardRecipient(c.id, 'juist@voorbeeld.test');
    const fixed = await reload(c.id);
    expect((await sendGiftCard(fixed as never, `opnieuw:${c.id}`)).status).toBe('mock');
    expect((await mailsOf(c.id)).at(-1)).toMatchObject({ type: 'cadeaubon', recipient: 'juist@voorbeeld.test' });
    expect(await sendDueGiftCards()).toEqual({ sent: 0, failed: 0 });
  });

  it('de dagelijkse taak weigert zonder of met een fout geheim', async () => {
    const { GET } = await import('@/app/api/cron/cadeaubonnen/route');
    const call = (auth?: string) =>
      GET(new Request('http://localhost/api/cron/cadeaubonnen', { headers: auth ? { authorization: auth } : {} }));
    expect((await call('Bearer undefined')).status).toBe(401);
    process.env.CRON_SECRET = 'alleen-voor-deze-test-1234';
    resetEnvCache();
    try {
      expect((await call()).status).toBe(401);
      expect((await call('Bearer fout')).status).toBe(401);
      const ok = await call('Bearer alleen-voor-deze-test-1234');
      expect(ok.status).toBe(200);
      expect(await ok.json()).toEqual({ sent: 0, failed: 0 });
    } finally {
      delete process.env.CRON_SECRET;
      resetEnvCache();
    }
  });
});

describe('gebruiken', () => {
  it('duurder dan het saldo: de klant betaalt het verschil via Mollie', async () => {
    const c = await paidCard({ amountCents: 2000 });
    const order = await createOrder(checkout(c.code.toLowerCase()));
    expect(order).toMatchObject({
      giftCardCode: c.code,
      giftCardCents: 2000,
      totalCents: PRICE - 2000,
      discountCode: null,
    });
    expect((await reload(c.id)).balanceCents).toBe(0); // reserved
    const { paid } = await startPayment(order.id);
    expect(paid).toBeUndefined();
    const [p] = await paymentsOf(order.id);
    expect(p!.amountCents).toBe(PRICE - 2000);
    const [mollie] = await (await getDb()).select().from(mockPayments).where(eq(mockPayments.id, p!.molliePaymentId));
    expect(mollie!.description).toContain('20,00 euro cadeaubon');
    await finish(order.id, 'paid');
    expect((await orderRow(order.id)).status).not.toBe('wacht_op_betaling');
    expect((await moves(c.id)).map((m) => [m.type, m.amountCents])).toEqual([
      ['aankoop', 2000],
      ['gebruik', -2000],
    ]);
    expect(giftCardStatus(await reload(c.id))).toBe('op');
    await assertPrintable(await orderRow(order.id));
    await expect(createOrder(checkout(c.code))).rejects.toEqual(refused('op'));
  });

  it('bon dekt alles: geen Mollie-betaling, meteen betaald, aparte gebeurtenis, gewone flow en restsaldo', async () => {
    const create = vi.spyOn(mockPaymentsProvider, 'createPayment');
    const c = await paidCard({ amountCents: 10000 });
    create.mockClear();
    const order = await createOrder(checkout(c.code));
    expect(order.totalCents).toBe(0);
    const res = await startPayment(order.id);
    expect(res.paid).toBe(true);
    expect(res.checkoutUrl).toContain(`/bestelling/${order.number}`);
    expect(create).not.toHaveBeenCalled();
    expect(await paymentsOf(order.id)).toHaveLength(0);
    expect((await orderRow(order.id)).status).toBe('betaald');
    await runAfterPaid(order.id);

    const db = await getDb();
    const events = await db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id));
    expect(events.filter((e) => e.reason?.includes('Volledig betaald met cadeaubon'))).toHaveLength(1);
    expect((await db.select().from(printJobs).where(eq(printJobs.orderId, order.id))).length).toBeGreaterThan(0); // the draft order at the (mock) printer
    expect((await orderRow(order.id)).status).toBe('bij_drukker_concept');
    const mails = await db.select().from(emailLog).where(eq(emailLog.orderId, order.id));
    const confirmation = mails.find((m) => m.type === 'bestelbevestiging')!;
    expect(confirmation.previewText).toContain(c.code);
    expect(confirmation.previewText!.replace(/\s+/g, ' ')).toContain(
      `Resterend saldo op je cadeaubon: ${formatEuro(10000 - PRICE).replace(/\s+/g, ' ')}`,
    );
    expect((await reload(c.id)).balanceCents).toBe(10000 - PRICE);
    // The rest works for the next order.
    expect((await createOrder(checkout(c.code))).giftCardCents).toBe(Math.min(PRICE, 10000 - PRICE));
  });

  it('het restsaldo blijft bruikbaar over meerdere bestellingen, tot de bon leeg is', async () => {
    const c = await paidCard({ amountCents: 10000 });
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      const o = await createOrder(checkout(c.code));
      await startPayment(o.id);
      if (o.totalCents > 0) await finish(o.id, 'paid');
      seen.push((await reload(c.id)).balanceCents);
    }
    expect(seen).toEqual([10000 - PRICE, 10000 - 2 * PRICE, 0]);
    expect((await reload(c.id)).expiresOn).toBe(addMonths(today, 24)); // using it does not change the last day
  });

  it('zonder volledige dekking wordt niets "betaald" buiten Mollie om', async () => {
    const c = await paidCard({ amountCents: 2000 });
    const partly = await createOrder(checkout(c.code));
    await expect(transition(partly.id, 'betaald', 'giftcard')).rejects.toThrow();
    const none = await createOrder(checkout(''));
    await expect(transition(none.id, 'betaald', 'giftcard')).rejects.toThrow();
    for (const o of [partly, none]) expect((await orderRow(o.id)).status).toBe('concept');
    expect(canTransition('wacht_op_betaling', 'betaald', 'giftcard')).toBe(false);
    for (const actor of ['admin', 'system', 'customer', 'print'] as const)
      expect(canTransition('concept', 'betaald', actor)).toBe(false);
  });

  it('de drukker krijgt niets voor € 0 als de bon het bedrag niet echt vasthoudt', async () => {
    const c = await paidCard({ amountCents: 10000 });
    const order = await createOrder(checkout(c.code));
    await startPayment(order.id);
    const row = await orderRow(order.id);
    await assertPrintable(row);
    await expect(assertPrintable({ ...row, giftCardCode: null })).rejects.toBeInstanceOf(NotPaidError);
    await expect(assertPrintable({ ...row, giftCardCents: row.giftCardCents - 1 })).rejects.toBeInstanceOf(
      NotPaidError,
    );
    const other = await createOrder(checkout(''));
    await expect(assertPrintable({ ...other, status: 'betaald', totalCents: 0 })).rejects.toBeInstanceOf(NotPaidError);
  });

  it.each(['failed', 'expired', 'canceled'] as const)(
    'betaling %s: het bedrag komt terug op de bon, één keer',
    async (status) => {
      const c = await paidCard({ amountCents: 2000 });
      const order = await createOrder(checkout(c.code));
      await startPayment(order.id);
      await finish(order.id, status);
      await finish(order.id, status);
      expect((await reload(c.id)).balanceCents).toBe(2000);
      expect((await moves(c.id)).map((m) => m.type)).toEqual(['aankoop', 'gebruik', 'vrijgave']);
      // Pay again: reserved again, and paid this time.
      await startPayment(order.id);
      expect((await reload(c.id)).balanceCents).toBe(0);
      await finish(order.id, 'paid');
      expect(await heldByOrder(await getDb(), order.id)).toBe(2000);
      expect((await reload(c.id)).balanceCents).toBe(0);
    },
  );

  it('Mollie onbereikbaar: het bedrag komt meteen terug', async () => {
    const c = await paidCard({ amountCents: 2000 });
    const order = await createOrder(checkout(c.code));
    vi.spyOn(mockPaymentsProvider, 'createPayment').mockRejectedValueOnce(new Error('Mollie onbereikbaar'));
    await expect(startPayment(order.id)).rejects.toThrow('Mollie onbereikbaar');
    expect((await reload(c.id)).balanceCents).toBe(2000);
  });

  it('een betaalde bestelling annuleren zet het deel van de bon terug', async () => {
    const c = await paidCard({ amountCents: 10000 });
    const order = await createOrder(checkout(c.code));
    await startPayment(order.id);
    await transition(order.id, 'geannuleerd', 'admin', { reason: 'test' });
    expect((await reload(c.id)).balanceCents).toBe(10000);
    const events = await (await getDb()).select().from(orderEvents).where(eq(orderEvents.orderId, order.id));
    expect(events.some((e) => e.reason?.includes('teruggezet op cadeaubon'))).toBe(true);
  });

  it('opnieuw betalen kan niet als het saldo intussen elders gebruikt is', async () => {
    const c = await paidCard({ amountCents: 2000 });
    const a = await createOrder(checkout(c.code));
    await startPayment(a.id);
    await finish(a.id, 'failed');
    await createOrder(checkout(c.code)); // takes the balance
    await expect(startPayment(a.id)).rejects.toEqual(refused('op'));
    expect(await paymentsOf(a.id)).toHaveLength(1); // nothing new at Mollie
  });

  it('betaald terwijl de bon het bedrag niet meer vasthoudt: de betaling telt, en het beheer krijgt een melding', async () => {
    const c = await paidCard({ amountCents: 2000 });
    const order = await createOrder(checkout(c.code));
    await startPayment(order.id);
    // Cannot happen through the shop; simulated by hand: the hold is gone and the balance is used up.
    const db = await getDb();
    await db
      .insert(giftCardMoves)
      .values({ giftCardId: c.id, type: 'vrijgave', amountCents: 2000, orderId: order.id, actor: 'test' });
    await db
      .insert(giftCardMoves)
      .values({ giftCardId: c.id, type: 'correctie', amountCents: -2000, actor: 'test', reason: 'test' });
    await finish(order.id, 'paid');
    expect((await orderRow(order.id)).status).toBe('betaald');
    const events = await db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id));
    expect(events.some((e) => e.reason?.includes('te weinig saldo'))).toBe(true);
  });

  it('twee bestellingen tegelijk gebruiken samen nooit meer dan het saldo', async () => {
    const c = await paidCard({ amountCents: 5000 });
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => createOrder(checkout(c.code))));
    const made = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    expect(made.length).toBeGreaterThan(0);
    expect(made.reduce((s, o) => s + o.giftCardCents, 0)).toBeLessThanOrEqual(5000);
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toMatchObject({ name: 'GiftCardError' });
    expect((await reload(c.id)).balanceCents).toBe(5000 - made.reduce((s, o) => s + o.giftCardCents, 0));
  });

  it('twee keer tegelijk betalen voor dezelfde bestelling neemt het bedrag één keer', async () => {
    const c = await paidCard({ amountCents: 10000 });
    const order = await createOrder(checkout(c.code));
    const res = await Promise.allSettled([startPayment(order.id), startPayment(order.id)]);
    expect(res.filter((r) => r.status === 'fulfilled' && r.value.paid)).toHaveLength(1);
    expect((await reload(c.id)).balanceCents).toBe(10000 - PRICE);
  });

  it('het totaal dat de klant zag, telt: een gewijzigd saldo geeft een melding', async () => {
    const c = await paidCard({ amountCents: 2000 });
    await expect(createOrder(checkout(c.code, { expectedTotalCents: 0 }))).rejects.toEqual(refused('gewijzigd'));
    await createOrder(checkout(c.code, { expectedTotalCents: PRICE - 2000 }));
  });

  it('een kortingscode blijft gewoon werken; één code per bestelling', async () => {
    const code = (await createCode('Testernaam', '2099-12-31', 'test', EURO_1)).code;
    expect(await createOrder(checkout(code))).toMatchObject({ totalCents: 100, giftCardCode: null, giftCardCents: 0 });
  });
});

describe('weigeren', () => {
  it('onbekend, verlopen en uitgeschakeld, elk met een duidelijke melding', async () => {
    const c = await paidCard();
    await expect(createOrder(checkout('TAPER-BON-2222-3333'))).rejects.toEqual(refused('onbekend'));
    await expect(createOrder(checkout('TAPER-BON-12'))).rejects.toEqual(refused('onbekend'));
    const set = async (v: Partial<GiftCard>) => (await getDb()).update(giftCards).set(v).where(eq(giftCards.id, c.id));
    await set({ expiresOn: dayFromNow(-1) });
    await expect(createOrder(checkout(c.code))).rejects.toEqual(refused('verlopen'));
    await set({ expiresOn: today });
    expect((await checkGiftCardForVisitor(c.code, 'bezoeker-geldig')).ok).toBe(true); // the last day still counts
    await disableGiftCard(c.id);
    await expect(createOrder(checkout(c.code))).rejects.toEqual(refused('uitgeschakeld'));
    expect(await checkGiftCardForVisitor(c.code, 'bezoeker-uit')).toEqual({
      ok: false,
      message: GIFT_CARD_MESSAGES.uitgeschakeld,
    });
  });

  it('een bon die nog niet betaald is, bestaat niet voor de klant', async () => {
    const c = await started();
    expect(giftCardStatus(c)).toBe('niet_betaald');
  });

  it('gokken wordt gestopt, samen met foute kortingscodes; een juiste code telt niet mee', async () => {
    const c = await paidCard();
    for (let i = 0; i < 12; i++) expect((await checkGiftCardForVisitor(c.code, 'eerlijk')).ok).toBe(true);
    for (let i = 0; i < 5; i++) await checkGiftCardForVisitor('TAPER-BON-2222-3333', 'gokker');
    for (let i = 0; i < 5; i++) await checkCodeForVisitor('TAPER-2222-3333', 'geen', 'gokker');
    const blocked = await checkGiftCardForVisitor(c.code, 'gokker');
    expect(blocked).toMatchObject({ ok: false, message: expect.stringContaining('Te veel foute codes') });
  });
});

describe('beheer', () => {
  it('saldo corrigeren: met reden in het logboek, nooit onder nul, niet op een onbetaalde bon', async () => {
    const c = await paidCard();
    expect(await correctGiftCard(c.id, 1000, 'Te weinig aangerekend', 'beheer:test')).toBe(true);
    expect(await correctGiftCard(c.id, -6001, 'Te veel', 'beheer:test')).toBe(false);
    expect(await correctGiftCard(c.id, -6000, 'Leeg', 'beheer:test')).toBe(true);
    expect((await reload(c.id)).balanceCents).toBe(0);
    expect(
      (await moves(c.id)).filter((m) => m.type === 'correctie').map((m) => [m.amountCents, m.reason, m.actor]),
    ).toEqual([
      [1000, 'Te weinig aangerekend', 'beheer:test'],
      [-6000, 'Leeg', 'beheer:test'],
    ]);
    const unpaid = await started();
    expect(await correctGiftCard(unpaid.id, 1000, 'x', 'beheer:test')).toBe(false);
    expect(await disableGiftCard(unpaid.id)).toBe(false);
  });

  it('een nieuwe geldigheid geldt niet voor een aankoop die al bezig is', async () => {
    const c = await started();
    await saveSetting('cadeaubon', { minCents: MIN, maxCents: MAX, validMonths: 36 }, 'test');
    await setMockPaymentStatus(c.molliePaymentId!, 'paid');
    await processMolliePayment(c.molliePaymentId!);
    expect((await reload(c.id)).expiresOn).toBe(addMonths(today, 24));
    expect((await paidCard()).expiresOn).toBe(addMonths(today, 36));
  });
});

describe('voornaam en familienaam apart (fase 19)', () => {
  it('elk van de vier naamvelden is verplicht', async () => {
    const r = await createGiftCard(
      purchase({ buyerFirstName: '', buyerLastName: ' ', recipientFirstName: '', recipientLastName: '' }),
    );
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual([
      'buyerFirstName',
      'buyerLastName',
      'recipientFirstName',
      'recipientLastName',
    ]);
  });

  it('bewaart beide namen en de volledige naam', async () => {
    const c = await started({ buyerFirstName: ' Jan ', buyerLastName: 'Van den  Voorbeeld' });
    expect(c).toMatchObject({
      buyerFirstName: 'Jan',
      buyerLastName: 'Van den Voorbeeld',
      buyerName: 'Jan Van den Voorbeeld',
      recipientFirstName: 'Lotte',
      recipientLastName: 'Ontvanger',
      recipientName: 'Lotte Ontvanger',
    });
  });

  it('mails: alleen de voornamen van koper en ontvanger', async () => {
    const forBuyer = await paidCard();
    const [buyerMail] = await mailsOf(forBuyer.id);
    expect(buyerMail!.subject).toBe('Je cadeaubon van Taper voor Lotte');
    expect(buyerMail!.previewText).toContain('De cadeaubon voor Lotte zit als PDF');

    const forRecipient = await paidCard(toRecipient(dayFromNow(3)));
    const [planned] = await mailsOf(forRecipient.id);
    expect(planned!.subject).toBe('Je cadeaubon van Taper voor Lotte');
    expect(planned!.previewText).toContain('Bedankt, Test');
    expect(planned!.previewText).toContain('naar Lotte (ontvanger@voorbeeld.test)');
    expect(planned!.previewText).not.toContain('Ontvanger (');

    const today = await paidCard(toRecipient(brusselsDate()));
    const card = (await mailsOf(today.id)).find((m) => m.type === 'cadeaubon')!;
    expect(card.subject).toBe('Test geeft je een cadeaubon van Taper');
    expect(card.previewText).toContain('Dag Lotte, een cadeau voor jou');
    expect(card.previewText).toContain('Test geeft je een cadeaubon van Taper. Daarmee');
    expect(card.previewText).toContain('Zo gebruik je de bon: ontwerp een poster');
    for (const m of await mailsOf(today.id)) expect(`${m.subject} ${m.previewText}`).not.toMatch(/Koper|Lotte Ontvanger/);
  });
});


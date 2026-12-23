import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv, resetEnvCache, env } from '@/lib/env';
import { indexingAllowed } from '@/lib/seo';
import { EtalageError, isBlockedInEtalage } from '@/lib/site-mode';

// Server actions read request headers/cookies; in the showcase they must refuse BEFORE touching any of that.
vi.mock('next/headers', () => ({
  headers: async () => {
    throw new Error('headers() mag in de etalage niet aangeroepen worden');
  },
  cookies: async () => {
    throw new Error('cookies() mag in de etalage niet aangeroepen worden');
  },
}));

// As after the real launch; during the soft launch this switch is off (tests/unit/kortingscodes.test.ts).
vi.mock('@/lib/features', async (orig) => ({ ...(await orig<typeof import('@/lib/features')>()), SEARCH_ENGINES_ALLOWED: true }));

describe('SITE_MODE: validatie', () => {
  it('standaard winkel', () => {
    expect(parseEnv({}).modes.site).toBe('winkel');
    expect(parseEnv({ SITE_MODE: '' }).modes.site).toBe('winkel');
  });

  it('etalage, ook met hoofdletters of spaties', () => {
    expect(parseEnv({ SITE_MODE: 'etalage' }).modes.site).toBe('etalage');
    expect(parseEnv({ SITE_MODE: ' Etalage ' }).modes.site).toBe('etalage');
  });

  it('een onbekende waarde start de site niet (liever geen site dan per ongeluk een winkel)', () => {
    expect(() => parseEnv({ SITE_MODE: 'showroom' })).toThrow(/SITE_MODE/);
  });

  it('in de etalage staan winkel, analytics en tracking uit, wat de andere variabelen ook zeggen', () => {
    const e = parseEnv({
      SITE_MODE: 'etalage',
      SHOP_MODE: 'live',
      PAYMENTS_MODE: 'live',
      MOLLIE_API_KEY: 'live_voorbeeld',
      ANALYTICS_MODE: 'live',
      TRACKING_MODE: 'live',
      NEXT_PUBLIC_GTM_ID: 'GTM-AB12CDE',
    });
    expect(e.modes).toMatchObject({ site: 'etalage', shop: 'test', analytics: 'off', tracking: 'off' });
    expect(e.warnings.join(' ')).toContain('SITE_MODE=etalage');
  });
});

describe('niet indexeren', () => {
  const combos: [string, string, Record<string, string>, boolean][] = [
    ['winkel', 'test', {}, false],
    ['winkel', 'live zonder echte betalingen', { SHOP_MODE: 'live' }, false],
    ['winkel', 'live', { SHOP_MODE: 'live', PAYMENTS_MODE: 'live', MOLLIE_API_KEY: 'live_voorbeeld' }, true],
    ['etalage', 'test', { SITE_MODE: 'etalage' }, false],
    ['etalage', 'live', { SITE_MODE: 'etalage', SHOP_MODE: 'live', PAYMENTS_MODE: 'live', MOLLIE_API_KEY: 'live_voorbeeld' }, false],
  ];
  it.each(combos)('SITE_MODE=%s, SHOP_MODE=%s → indexeren: %s', (_site, _shop, vars, expected) => {
    expect(indexingAllowed(parseEnv(vars))).toBe(expected);
  });
});

describe('afgeschermde paden in de etalage', () => {
  it.each(['/bestellen', '/bestelling/TP-2026-00001', '/beheer', '/beheer/login', '/dev/betaling', '/api/webhooks/mollie', '/api/verhaal'])('%s', (p) => {
    expect(isBlockedInEtalage(p)).toBe(true);
  });
  it.each(['/', '/maak', '/zone-2', '/cadeau', '/wedstrijden', '/over', '/vragen', '/cookies', '/bestellingen-info'])('%s blijft open', (p) => {
    expect(isBlockedInEtalage(p)).toBe(false);
  });
});

describe('etalage: alles weigert, niets wordt geopend of geschreven', () => {
  beforeEach(() => {
    process.env.SITE_MODE = 'etalage';
    delete (globalThis as { __taperSecret?: unknown }).__taperSecret;
    resetEnvCache();
  });
  afterEach(() => {
    delete process.env.SITE_MODE;
    delete (globalThis as { __taperSecret?: unknown }).__taperSecret;
    resetEnvCache();
  });

  const form = (data: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(data)) f.set(k, v);
    return f;
  };

  it('bestel- en betaalacties weigeren', async () => {
    const { createOrderAction, retryPaymentAction } = await import('@/app/actions/checkout');
    await expect(createOrderAction({})).rejects.toBeInstanceOf(EtalageError);
    await expect(retryPaymentAction(form({ number: 'TP-2026-00001', token: 'x' }))).rejects.toBeInstanceOf(EtalageError);
    const { createOrder, startPayment } = await import('@/lib/orders/checkout');
    await expect(createOrder({} as never)).rejects.toBeInstanceOf(EtalageError);
    const { buyGiftCardAction, retryGiftCardPaymentAction } = await import('@/app/actions/gift-cards');
    await expect(buyGiftCardAction({})).rejects.toBeInstanceOf(EtalageError);
    await expect(retryGiftCardPaymentAction(form({ id: 'x' }))).rejects.toBeInstanceOf(EtalageError);
    await expect(startPayment('00000000-0000-0000-0000-000000000000')).rejects.toBeInstanceOf(EtalageError);
    const { processMolliePayment } = await import('@/lib/orders/payments');
    await expect(processMolliePayment('tr_abc')).rejects.toBeInstanceOf(EtalageError);
  });

  it('contactactie weigert', async () => {
    const { contactAction } = await import('@/app/actions/public');
    await expect(contactAction({ status: 'idle' }, form({ name: 'A', organisation: 'B', email: 'a@voorbeeld.test' }))).rejects.toBeInstanceOf(EtalageError);
    const { submitContact } = await import('@/lib/contact/service');
    await expect(submitContact({ name: 'A', organisation: 'B', email: 'a@voorbeeld.test', message: '', subject: 'anders' })).rejects.toBeInstanceOf(EtalageError);
  });

  it('beheeracties en mails weigeren', async () => {
    const { devLoginAction, requestCodeAction, saveNoticeAction, verifyCodeAction } = await import('@/app/beheer/actions');
    await expect(devLoginAction()).rejects.toBeInstanceOf(EtalageError);
    await expect(requestCodeAction({}, form({ email: 'a@voorbeeld.test' }))).rejects.toBeInstanceOf(EtalageError);
    await expect(verifyCodeAction({}, form({ email: 'a@voorbeeld.test', code: '123456' }))).rejects.toBeInstanceOf(EtalageError);
    await expect(saveNoticeAction({}, form({ text: 'x' }))).rejects.toThrow(); // assertAdmin: no admin in the showcase
    const { sendEmail } = await import('@/lib/email/send');
    await expect(sendEmail({} as never)).rejects.toBeInstanceOf(EtalageError);
  });

  it('route handlers (webhooks, API) geven 404', async () => {
    const routes = [
      await import('@/app/api/webhooks/mollie/route'),
      await import('@/app/api/webhooks/gelato/route'),
      await import('@/app/api/webhooks/printumo/route'),
      await import('@/app/api/verhaal/route'),
      await import('@/app/api/a/route'),
      await import('@/app/dev/betaling/kies/route'),
    ];
    const cron = await import('@/app/api/cron/cadeaubonnen/route');
    expect((await cron.GET(new Request('http://localhost/x'))).status).toBe(404);
    const cronPrintumo = await import('@/app/api/cron/printumo/route');
    expect((await cronPrintumo.GET(new Request('http://localhost/x'))).status).toBe(404);
    for (const r of routes) {
      const res = await r.POST(new Request('http://localhost/x', { method: 'POST', body: 'id=tr_abc' }));
      expect(res.status).toBe(404);
    }
  });

  it('de database wordt nooit geopend', async () => {
    const { getDb } = await import('@/db/client');
    await expect(getDb()).rejects.toThrow('Geen database in de etalagemodus');
  });

  it('het geheime sleutelbestand wordt niet geschreven', async () => {
    const { signToken } = await import('@/lib/security/tokens');
    expect(await signToken('x')).toMatch(/^[\w-]+$/);
    expect(fs.existsSync(path.join(env().dataDir, 'app-secret'))).toBe(false);
  });
});

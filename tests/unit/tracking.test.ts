import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orders } from '@/db/schema';
import { parseEnv } from '@/lib/env';
import { CONSENT_DEFAULTS, consentDefaultScript, gtmLoaderScript } from '@/components/site/Tracking';
import {
  addPaymentInfoEvent,
  addShippingInfoEvent,
  beginCheckoutEvent,
  centsToEuro,
  containsPersonalData,
  generateLeadEvent,
  posterItem,
  purchaseEvent,
  signUpEvent,
  viewItemEvent,
} from '@/lib/tracking/datalayer';
import { claimPurchaseEvent } from '@/lib/tracking/service';
import { createTestOrder } from './helpers';

const framed = { format: '30x40', paper: 'mat', frame: 'zwart' } as const;

describe('tracking: omgevingsvariabelen', () => {
  it('staat standaard uit', () => {
    const e = parseEnv({});
    expect(e.modes.tracking).toBe('off');
    expect(e.gtmId).toBeNull();
    expect(e.cmp).toBeNull();
  });

  it('alleen aan met TRACKING_MODE=live én een geldige container-ID', () => {
    expect(parseEnv({ NEXT_PUBLIC_GTM_ID: 'GTM-AB12CDE' }).modes.tracking).toBe('off');
    expect(parseEnv({ TRACKING_MODE: 'live' }).modes.tracking).toBe('off');
    expect(parseEnv({ TRACKING_MODE: 'live', NEXT_PUBLIC_GTM_ID: 'GTM-AB12CDE' }).modes.tracking).toBe('live');
    const bad = parseEnv({ TRACKING_MODE: 'live', NEXT_PUBLIC_GTM_ID: "GTM-1');alert(1);//" });
    expect(bad.modes.tracking).toBe('off');
    expect(bad.warnings.join(' ')).toContain('NEXT_PUBLIC_GTM_ID');
    expect(parseEnv({ TRACKING_MODE: 'aan', NEXT_PUBLIC_GTM_ID: 'GTM-AB12CDE' }).modes.tracking).toBe('off');
  });

  it('CMP: alleen cookiebot of cookiefirst', () => {
    expect(parseEnv({ NEXT_PUBLIC_CMP: 'Cookiebot' }).cmp).toBe('cookiebot');
    expect(parseEnv({ NEXT_PUBLIC_CMP: 'cookiefirst' }).cmp).toBe('cookiefirst');
    expect(parseEnv({ NEXT_PUBLIC_CMP: 'onetrust' }).cmp).toBeNull();
  });
});

describe('tracking: consent en GTM-script', () => {
  it('consent-standaard: vier signalen op denied, security_storage granted, wait_for_update 500', () => {
    expect(CONSENT_DEFAULTS).toEqual({
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
      security_storage: 'granted',
      wait_for_update: 500,
    });
    const js = consentDefaultScript();
    expect(js.indexOf('window.dataLayer')).toBeLessThan(js.indexOf("gtag('consent','default'"));
    expect(js).not.toContain('googletagmanager');
  });

  it('GTM-loader weigert een ongeldige ID', () => {
    expect(gtmLoaderScript('GTM-AB12CDE')).toContain("'GTM-AB12CDE'");
    expect(() => gtmLoaderScript("GTM-X');alert(1)//")).toThrow();
  });
});

describe('dataLayer-builders', () => {
  it('bedragen in euro, niet in cent', () => {
    expect(centsToEuro(8900)).toBe(89);
    expect(centsToEuro(4450)).toBe(44.5);
    expect(centsToEuro(12405)).toBe(124.05);
    expect(() => centsToEuro(10.5)).toThrow();
  });

  it('item: poster, formaat, lijst, papier en prijs', () => {
    expect(posterItem(framed, 8900)).toEqual({
      item_id: 'poster-30x40-zwart-mat',
      item_name: 'Poster 30 × 40 cm',
      item_brand: 'Taper',
      item_category: 'Poster',
      item_variant: 'Zwart hout, mat',
      price: 89,
      quantity: 1,
    });
  });

  it('view_item, begin_checkout, add_shipping_info en add_payment_info in GA4-formaat', () => {
    for (const [build, name] of [
      [viewItemEvent, 'view_item'],
      [beginCheckoutEvent, 'begin_checkout'],
      [addShippingInfoEvent, 'add_shipping_info'],
      [addPaymentInfoEvent, 'add_payment_info'],
    ] as const) {
      const e = build({ format: '50x70', paper: 'zijdeglans', frame: 'eiken' }, 12400);
      expect(e.event).toBe(name);
      expect(e.ecommerce).toMatchObject({ currency: 'EUR', value: 124 });
      expect(e.ecommerce.items[0]).toMatchObject({ item_id: 'poster-50x70-eiken-zijdeglans', price: 124, quantity: 1 });
    }
  });

  it('purchase: bestelnummer, waarde zonder verzending, verzending apart, items uit de bestelling', () => {
    const e = purchaseEvent({ number: 'TP-2026-00042', subtotalCents: 12400, shippingCents: 695, items: [{ format: '50x70', paper: 'zijdeglans', frame: 'eiken', unitPriceCents: 12400, quantity: 1 }] });
    expect(e).toEqual({
      event: 'purchase',
      ecommerce: {
        transaction_id: 'TP-2026-00042',
        currency: 'EUR',
        value: 124,
        shipping: 6.95,
        items: [
          { item_id: 'poster-50x70-eiken-zijdeglans', item_name: 'Poster 50 × 70 cm', item_brand: 'Taper', item_category: 'Poster', item_variant: 'Eiken, zijdeglans', price: 124, quantity: 1 },
        ],
      },
    });
  });

  it('sign_up en generate_lead zonder gegevens van de bezoeker', () => {
    expect(signUpEvent()).toEqual({ event: 'sign_up', method: 'wachtlijst' });
    expect(generateLeadEvent()).toEqual({ event: 'generate_lead', lead_source: 'wedstrijden_en_clubs' });
  });
});

describe('dataLayer: nooit persoonsgegevens', () => {
  // An order "full of sensitive fields", as it is stored in the database.
  const sensitive = {
    id: '0b9f3b0e-1111-4222-8333-944455556666',
    number: 'TP-2026-00077',
    accessToken: 'Zk3s9Qp0LmN8vB7xC6zA5yW4tR2uE1iO',
    email: 'gevoelig.persoon@voorbeeld.test',
    name: 'Gevoelige Persoon',
    phone: '+32 470 12 34 56',
    billingAddress: { name: 'Gevoelige Persoon', street: 'Geheimstraat 13', postalCode: '3500', city: 'Hasselt', country: 'BE' },
    shippingAddress: { name: 'Ontvanger Geheim', street: 'Verborgenlaan 7', postalCode: '1234 AB', city: 'Utrecht', country: 'NL' },
    giftMessage: 'Proficiat met je eerste marathon, liefste Geheimnaam!',
    subtotalCents: 8900,
    shippingCents: 0,
    totalCents: 8900,
    items: [
      {
        format: '30x40',
        paper: 'mat',
        frame: 'zwart',
        unitPriceCents: 8900,
        quantity: 1,
        posterConfig: { story: 'Een heel persoonlijk verhaal over de route langs het huis van oma.', route: { points: [[50.930412, 5.338123]] } },
      },
    ],
  } as const;
  const SECRETS = [
    'gevoelig.persoon',
    '@',
    'Gevoelige',
    'Geheimstraat',
    'Verborgenlaan',
    'Hasselt',
    'Utrecht',
    '470',
    'Proficiat',
    'oma',
    '50.93',
    '5.338',
    sensitive.accessToken,
    sensitive.id,
    'Ontvanger',
  ];

  it('purchase met een bestelling vol gevoelige velden bevat alleen product en bedragen', () => {
    // Even if a developer passes the whole order object, the builder only copies what it knows.
    const e = purchaseEvent(sensitive as never);
    const json = JSON.stringify(e);
    for (const s of SECRETS) expect(json, `"${s}" mag niet in de dataLayer`).not.toContain(s);
    expect(json).toContain('TP-2026-00077');
    expect(containsPersonalData(e)).toBe(false);
  });

  it('alle andere events bevatten evenmin persoonsgegevens', () => {
    const all = [viewItemEvent(framed, 8900), beginCheckoutEvent(framed, 8900), addShippingInfoEvent(framed, 8900), addPaymentInfoEvent(framed, 8900), signUpEvent(), generateLeadEvent()];
    for (const e of all) {
      const json = JSON.stringify(e);
      for (const s of SECRETS) expect(json).not.toContain(s);
      expect(containsPersonalData(e)).toBe(false);
    }
  });

  it('het vangnet herkent e-mail, telefoon, coördinaten, tokens en lange tekst', () => {
    expect(containsPersonalData({ event: 'x', email: 'a@b.be' })).toBe(true);
    expect(containsPersonalData({ event: 'x', tel: '+32 470 12 34 56' })).toBe(true);
    expect(containsPersonalData({ event: 'x', lat: 50.930412 })).toBe(true);
    expect(containsPersonalData({ event: 'x', t: sensitive.accessToken })).toBe(true);
    expect(containsPersonalData({ event: 'x', msg: sensitive.items[0].posterConfig.story + ' en nog meer tekst om lang genoeg te zijn.' })).toBe(true);
    expect(containsPersonalData({ event: 'x', pc: '1234 AB' })).toBe(true);
    expect(containsPersonalData({ event: 'x', ecommerce: { transaction_id: 'TP-2026-00001', value: 44.5 } })).toBe(false);
  });
});

describe('purchase: maximaal één keer, alleen als betaald', () => {
  it('niet voor een bestelling die nog wacht, mislukt of verlopen is', async () => {
    for (const status of ['wacht_op_betaling', 'betaling_mislukt', 'verlopen', 'concept', 'geannuleerd'] as const) {
      const o = await createTestOrder(status);
      expect(await claimPurchaseEvent(o.id, true)).toBeNull();
    }
  });

  it('niet als tracking uit staat (en dan wordt ook niets gemarkeerd)', async () => {
    const o = await createTestOrder('betaald');
    expect(await claimPurchaseEvent(o.id, false)).toBeNull();
    const db = await getDb();
    const [row] = await db.select().from(orders).where(eq(orders.id, o.id));
    expect(row!.purchaseTrackedAt).toBeNull();
  });

  it('een betaalde bestelling geeft het event precies één keer, ook bij gelijktijdige verzoeken', async () => {
    const o = await createTestOrder('betaald');
    const results = await Promise.all([claimPurchaseEvent(o.id, true), claimPurchaseEvent(o.id, true), claimPurchaseEvent(o.id, true)]);
    const won = results.filter(Boolean);
    expect(won).toHaveLength(1);
    expect(won[0]).toEqual({ number: o.number, subtotalCents: 3900, shippingCents: 0, items: [{ format: '30x40', paper: 'mat', frame: 'geen', unitPriceCents: 3900, quantity: 1 }] });
    expect(await claimPurchaseEvent(o.id, true)).toBeNull();
  });

  it('ook voor een bestelling die al verder is dan betaald (bv. printbestand klaar)', async () => {
    const o = await createTestOrder('printbestand_klaar');
    expect(await claimPurchaseEvent(o.id, true)).not.toBeNull();
  });
});

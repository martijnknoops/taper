import { describe, expect, it } from 'vitest';
import { FORMATS, FRAMES, PAPERS, PRICES, priceBreakdown, type Country, type Format, type Frame, type Paper } from '@/lib/pricing';

/**
 * Guard rails for price changes by an agent (docs/prijzen-aanpassen.md). Catches typos such as
 * € 4,90 instead of € 49 (490 instead of 4900 cents) before anything reaches `main`.
 * Changing these limits is Martijn's decision, never the agent's.
 */
const EUR = 100;
const LIMITS = {
  poster: { min: 10 * EUR, max: 500 * EUR },
  shippingAndGiftWrap: { min: 0, max: 50 * EUR },
  digital: { min: 1 * EUR, max: 50 * EUR },
  /** Not named in the phase 9 brief; same bounds as shipping so a typo (e.g. 5000 for € 5) is caught too. */
  surcharge: { min: 0, max: 50 * EUR },
};

const isCents = (v: number) => Number.isInteger(v) && v >= 0;
const formats = Object.keys(FORMATS) as Format[];

describe('prijsgrenzen (bewaakt een tikfout bij een prijswijziging)', () => {
  it('alle bedragen zijn gehele eurocenten', () => {
    const all = [
      ...Object.values(PRICES.poster),
      ...Object.values(PRICES.framed),
      PRICES.zijdeglansSurcharge,
      ...Object.values(PRICES.shipping),
      ...(PRICES.digital === null ? [] : [PRICES.digital]),
      ...(PRICES.giftWrap === null ? [] : [PRICES.giftWrap]),
    ];
    for (const v of all) expect(isCents(v), `${v} is geen geheel aantal eurocent`).toBe(true);
  });

  it.each(formats)('poster %s, los en ingelijst, tussen € 10 en € 500', (f) => {
    for (const v of [PRICES.poster[f], PRICES.framed[f]]) {
      expect(v).toBeGreaterThanOrEqual(LIMITS.poster.min);
      expect(v).toBeLessThanOrEqual(LIMITS.poster.max);
    }
  });

  it('een ingelijste poster kost meer dan dezelfde poster zonder lijst', () => {
    for (const f of formats) expect(PRICES.framed[f]).toBeGreaterThan(PRICES.poster[f]);
  });

  it('verzendkosten tussen € 0 en € 50', () => {
    for (const c of Object.keys(PRICES.shipping) as Country[]) {
      expect(PRICES.shipping[c]).toBeGreaterThanOrEqual(LIMITS.shippingAndGiftWrap.min);
      expect(PRICES.shipping[c]).toBeLessThanOrEqual(LIMITS.shippingAndGiftWrap.max);
    }
  });

  it('cadeauverpakking tussen € 0 en € 50, of null (nog niet te koop)', () => {
    if (PRICES.giftWrap !== null) {
      expect(PRICES.giftWrap).toBeGreaterThanOrEqual(LIMITS.shippingAndGiftWrap.min);
      expect(PRICES.giftWrap).toBeLessThanOrEqual(LIMITS.shippingAndGiftWrap.max);
    }
  });

  it('digitale versie tussen € 1 en € 50, of null (nog niet te koop)', () => {
    if (PRICES.digital !== null) {
      expect(PRICES.digital).toBeGreaterThanOrEqual(LIMITS.digital.min);
      expect(PRICES.digital).toBeLessThanOrEqual(LIMITS.digital.max);
    }
  });

  it('meerprijs zijdeglans tussen € 0 en € 50', () => {
    expect(PRICES.zijdeglansSurcharge).toBeGreaterThanOrEqual(LIMITS.surcharge.min);
    expect(PRICES.zijdeglansSurcharge).toBeLessThanOrEqual(LIMITS.surcharge.max);
  });

  it('elke combinatie geeft een totaal dat Mollie aanvaardt (> € 0) en binnen de grenzen blijft', () => {
    for (const format of formats)
      for (const frame of Object.keys(FRAMES) as Frame[])
        for (const paper of Object.keys(PAPERS) as Paper[])
          for (const country of Object.keys(PRICES.shipping) as Country[]) {
            const b = priceBreakdown({ format, frame, paper }, country);
            expect(b.totalCents).toBeGreaterThanOrEqual(LIMITS.poster.min);
            expect(b.totalCents).toBeLessThanOrEqual(LIMITS.poster.max + LIMITS.surcharge.max + LIMITS.shippingAndGiftWrap.max);
          }
  });
});

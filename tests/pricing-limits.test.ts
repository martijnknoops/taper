import { describe, expect, it } from 'vitest';
import { FORMATS, FRAMES, NotForSaleError, PAPERS, PRICES, priceBreakdown, unitPriceOrNull, type Country, type Format, type Frame, type Paper } from '@/lib/pricing';
import { productKey, productUid } from '@/lib/integrations/print/products';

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
  /** Phase 11: surcharge for several routes on one print. Same bounds as the other surcharges (not set by Martijn yet). */
  multiRoute: { min: 0, max: 50 * EUR },
};

/** Phase 11: prices that may still be null (TODO Martijn). null = can be designed, not ordered. */
const zone3Prices = () => formats.flatMap((f) => [PRICES.zone3.poster[f], PRICES.zone3.framed[f]]);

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
      ...zone3Prices().filter((v): v is number => v !== null),
      ...(PRICES.multiRouteSurcharge === null ? [] : [PRICES.multiRouteSurcharge]),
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

  it('Zone 3: elke posterprijs (los en ingelijst) tussen € 10 en € 500, of null (nog niet te koop)', () => {
    for (const v of zone3Prices())
      if (v !== null) {
        expect(v).toBeGreaterThanOrEqual(LIMITS.poster.min);
        expect(v).toBeLessThanOrEqual(LIMITS.poster.max);
      }
  });

  it('Zone 3: ingelijst kost meer dan zonder lijst (als beide prijzen gekozen zijn)', () => {
    for (const f of formats) {
      const [loose, framed] = [PRICES.zone3.poster[f], PRICES.zone3.framed[f]];
      if (loose !== null && framed !== null) expect(framed).toBeGreaterThan(loose);
    }
  });

  it('toeslag meerdere routes tussen € 0 en € 50, of null (nog niet te koop)', () => {
    if (PRICES.multiRouteSurcharge !== null) {
      expect(PRICES.multiRouteSurcharge).toBeGreaterThanOrEqual(LIMITS.multiRoute.min);
      expect(PRICES.multiRouteSurcharge).toBeLessThanOrEqual(LIMITS.multiRoute.max);
    }
  });

  it('Zone 3 en meerdere routes: elke combinatie met een prijs geeft een geldig totaal; zonder prijs kan je niet bestellen', () => {
    for (const collection of ['zone2', 'zone3'] as const)
      for (const multiRoute of [false, true])
        for (const format of formats)
          for (const frame of Object.keys(FRAMES) as Frame[])
            for (const paper of Object.keys(PAPERS) as Paper[]) {
              const p = { format, frame, paper, collection, multiRoute };
              if (unitPriceOrNull(p) === null) {
                expect(() => priceBreakdown(p, 'BE')).toThrow(NotForSaleError);
                continue;
              }
              const b = priceBreakdown(p, 'BE');
              expect(b.totalCents).toBeGreaterThanOrEqual(LIMITS.poster.min);
              expect(b.totalCents).toBeLessThanOrEqual(LIMITS.poster.max + LIMITS.surcharge.max + LIMITS.multiRoute.max + LIMITS.shippingAndGiftWrap.max);
            }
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

  it('prijsopdracht 14 december: zijdeglans kost evenveel als mat, met en zonder lijst', () => {
    for (const format of formats)
      for (const frame of Object.keys(FRAMES) as Frame[])
        for (const multiRoute of [false, true]) {
          const mat = unitPriceOrNull({ format, frame, paper: 'mat', multiRoute });
          expect(mat).not.toBeNull();
          expect(unitPriceOrNull({ format, frame, paper: 'zijdeglans', multiRoute })).toBe(mat);
        }
  });

  it('prijsopdracht 14 december: lijst + zijdeglans wordt aanvaard en koppelt aan "Premium Semi-Glossy Paper Wooden Framed Poster"', () => {
    for (const format of formats)
      for (const frame of ['zwart', 'wit', 'eiken'] as const)
        for (const orientation of ['staand', 'liggend'] as const) {
          expect(() => priceBreakdown({ format, frame, paper: 'zijdeglans' }, 'BE')).not.toThrow();
          const uid = productUid(productKey(format, 'zijdeglans', frame, orientation));
          expect(uid, `${format} ${frame} ${orientation}`).not.toBeNull();
          const mm = format === '30x40' ? '300x400-mm' : '500x700-mm';
          const colour = { zwart: 'black', wit: 'white', eiken: 'natural-wood' }[frame];
          expect(uid).toMatch(new RegExp(`^frame_and_poster_mounted_product_frs_${mm}_frc_${colour}_frm_wood_.*_pf_${mm}_pt_200-gsm-coated-silk_.*_${orientation === 'staand' ? 'ver' : 'hor'}$`));
        }
  });
});

import { describe, expect, it, vi } from 'vitest';
import { checkoutSchema, posterConfigSchema } from '@/lib/orders/validation';
import { createOrder } from '@/lib/orders/checkout';
import { LEG_COLOURS_DARK, LEG_COLOURS_LIGHT, contrast, deltaE } from '@/lib/poster/colours';
import { PALETTES, ZONE3_PALETTES, posterSizeMm, renderPoster } from '@/lib/poster/render';
import { AUTO_PEAK, FLAT_GAIN_PER_10KM, REFERENCE_RELIEF_M, allocate, hasElevation, isFlatRoute, slices, verticalScale, zone3Possible } from '@/lib/poster/zone3';
import { NotForSaleError, PRICES, isForSale, priceBreakdown, unitPriceOrNull } from '@/lib/pricing';
import { FORMATS } from '@/lib/pricing';
import { MAX_LEGS } from '@/lib/route/multi';
import { STAGES, TRIATHLON, multiConfig, singleConfig } from './fixtures';

// Zone 3 is parked for visitors (lib/features.ts), but its code stays tested: the switch is on in this file.
vi.mock('@/lib/features', () => ({ ZONE3_ENABLED: true }));

const size = posterSizeMm(FORMATS['30x40']);
const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const unitsPerM = (svg: string) => Number(svg.match(/data-units-per-m="([\d.]+)"/)![1]);

describe('geen hoogte, dan geen Zone 3', () => {
  it('een bestand zonder hoogte kan geen Zone 3 worden, ook niet via de server', async () => {
    const c = await singleConfig('zonder-hoogte.gpx', { collection: 'zone3' });
    expect(hasElevation(c.route.points)).toBe(false);
    expect(zone3Possible(c)).toBe(false);
    const res = posterConfigSchema.safeParse(c);
    expect(res.success).toBe(false);
    expect(JSON.stringify(res.error!.issues)).toMatch(/hoogtegegevens/);
    // Zone 2 with the same file is fine.
    expect(posterConfigSchema.safeParse({ ...c, collection: 'zone2', zone3: undefined }).success).toBe(true);
    // The renderer draws no lines, and does not crash.
    expect(renderPoster(c, size).svg).not.toContain('data-zone3');
  });

  it('een bestand met hoogte kan het wel', async () => {
    const c = await singleConfig('heuvels.gpx', { collection: 'zone3' });
    expect(zone3Possible(c)).toBe(true);
    expect(posterConfigSchema.safeParse(c).success).toBe(true);
  });
});

describe('vlakke route', () => {
  it(`minder dan ${FLAT_GAIN_PER_10KM} hoogtemeters per 10 km is vlak`, async () => {
    expect(isFlatRoute((await singleConfig('vlak.gpx')).facts)).toBe(true);
    expect(isFlatRoute((await singleConfig('heuvels.gpx')).facts)).toBe(false);
    expect(isFlatRoute({ distanceM: 10000, elevationGainM: 29 })).toBe(true);
    expect(isFlatRoute({ distanceM: 10000, elevationGainM: 30 })).toBe(false);
    expect(isFlatRoute({ distanceM: 10000, elevationGainM: 29 }, 20)).toBe(false); // threshold is a parameter
    expect(isFlatRoute({ distanceM: 10000, elevationGainM: null })).toBe(false);
  });
});

describe('schaalregels hoogtelijnen', () => {
  it('de versterking verandert alleen de tekening, nooit de cijfers', async () => {
    for (const style of ['lijnen', 'ringen'] as const) {
      const c1 = await singleConfig('heuvels.gpx', { collection: 'zone3', zone3: { style, gain: 1 } });
      const c4 = { ...c1, zone3: { ...c1.zone3!, gain: 4 } };
      const a = renderPoster(c1, size).svg;
      const b = renderPoster(c4, size).svg;
      expect(texts(b)).toEqual(texts(a));
      expect(texts(a)).toContain(String(c1.facts.elevationGainM));
      expect(unitsPerM(b)).toBeCloseTo(unitsPerM(a) * 4, 3);
      expect(c4.facts).toBe(c1.facts);
    }
  });

  it('één schaal voor alle lijnen; automatisch vult hoogstens AUTO_PEAK lijnafstanden, een vlakke route blijft subtiel', () => {
    const s = (...lines: number[][]) => lines.map((values) => ({ leg: 0, values, min: Math.min(...values) }));
    const spacing = 10;
    // The line with the most relief (80 m) reaches AUTO_PEAK spacings; the other line (40 m) exactly half: one scale.
    const hilly = verticalScale(s([100, 180], [500, 540]), spacing, 1);
    expect(hilly.relief).toBe(80);
    expect(80 * hilly.unitsPerM).toBeCloseTo(AUTO_PEAK * spacing, 6);
    expect(40 * hilly.unitsPerM).toBeCloseTo((AUTO_PEAK * spacing) / 2, 6);
    const flat = verticalScale(s([0, 5]), spacing, 1);
    expect(5 * flat.unitsPerM).toBeCloseTo((AUTO_PEAK * spacing * 5) / REFERENCE_RELIEF_M, 6);
    expect(verticalScale(s([0, 5]), spacing, 3).unitsPerM).toBeCloseTo(flat.unitsPerM * 3, 9);
  });

  it('elke lijn is een gelijk stuk; bij meerdere onderdelen minstens één lijn per onderdeel', async () => {
    expect(allocate([1, 1, 1], 40)).toEqual([14, 13, 13]);
    expect(allocate([1500, 40000, 10000], 40)).toEqual([2, 30, 8]);
    expect(allocate([1, 2], 1)).toEqual([1, 1]);
    const c = await multiConfig(TRIATHLON, 'onderdelen', { collection: 'zone3' });
    const list = slices(c.route.points, 40, c.multi!.legs);
    expect(list).toHaveLength(40);
    expect(list.map((l) => l.leg)).toEqual([...list.map((l) => l.leg)].sort());
    expect(new Set(list.map((l) => l.leg))).toEqual(new Set([0, 1, 2]));
  });

  it('aantal lijnen 20 tot 80 en vlot genoeg voor een gsm', async () => {
    const c = await multiConfig(STAGES, 'etappes', { collection: 'zone3' });
    for (const lines of [20, 80]) {
      const svg = renderPoster({ ...c, zone3: { ...c.zone3!, lines } }, size).svg;
      expect(svg).toContain(`data-lines="${lines}"`);
    }
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) renderPoster({ ...c, zone3: { ...c.zone3!, lines: 80, style: i % 2 ? 'ringen' : 'lijnen' } }, size);
    // A phone is slower than this test machine; 80 lines must stay far below one frame budget × 10 here.
    expect((performance.now() - t0) / 5).toBeLessThan(150);
  });
});

describe('kleuren per onderdeel', () => {
  it('genoeg contrast op de achtergrond en duidelijk verschillend onderling', () => {
    const light = [PALETTES.basis.paper, PALETTES.ochtendloop.paper, ZONE3_PALETTES.licht.paper];
    const dark = [PALETTES.nachtrit.paper, PALETTES.baanronde.paper, PALETTES.bospad.paper, PALETTES.antraciet.paper, ZONE3_PALETTES.donker.paper];
    for (const [colours, papers] of [
      [LEG_COLOURS_LIGHT, light],
      [LEG_COLOURS_DARK, dark],
    ] as const) {
      // One colour per leg, as many as MAX_LEGS (9 since 21 December 2026): never the same colour twice on one poster.
      expect(colours).toHaveLength(MAX_LEGS);
      for (const c of colours)
        for (const p of papers) {
          expect(contrast(c, p), `${c} op ${p}`).toBeGreaterThanOrEqual(3);
          expect(deltaE(c, p), `${c} tegen papier ${p}`).toBeGreaterThanOrEqual(20);
        }
      for (let i = 0; i < colours.length; i++)
        for (let j = i + 1; j < colours.length; j++) expect(deltaE(colours[i]!, colours[j]!), `${colours[i]} en ${colours[j]}`).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('prijs null blokkeert bestellen van Zone 3', () => {
  it('"Prijs volgt" in de editor en een weigering op de server', async () => {
    const choice = { format: '30x40', paper: 'mat', frame: 'geen', collection: 'zone3' } as const;
    // TODO(Martijn): these two lines change once the Zone 3 prices are set.
    expect(PRICES.zone3.poster['30x40']).toBeNull();
    expect(unitPriceOrNull(choice)).toBeNull();
    expect(isForSale(choice)).toBe(false);
    expect(() => priceBreakdown(choice)).toThrow(NotForSaleError);
    expect(isForSale({ ...choice, collection: 'zone2' })).toBe(true);

    const config = await singleConfig('heuvels.gpx', { collection: 'zone3' });
    const data = checkoutSchema.parse({
      design: { config, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
      email: 'zone3@voorbeeld.test',
      billing: { firstName: 'Test', lastName: 'Klimmer', street: 'Heuvelweg', houseNumber: '2', addition: '', postalCode: '4000', city: 'Luik', country: 'BE' },
      isGift: false,
      acceptTerms: true,
    });
    await expect(createOrder(data)).rejects.toBeInstanceOf(NotForSaleError);
  });
});

describe('staand en liggend', () => {
  it('liggend wisselt breedte en hoogte; de korte zijde blijft 1000 eenheden', async () => {
    const c = await singleConfig('heuvels.gpx', { collection: 'zone3', orientation: 'liggend' });
    expect(posterSizeMm(FORMATS['30x40'], 'liggend')).toEqual({ widthMm: 400, heightMm: 300 });
    const { layout, svg } = renderPoster(c, posterSizeMm(FORMATS['30x40'], 'liggend'));
    expect(layout.width).toBeCloseTo(1333.3, 1);
    expect(layout.height).toBe(1000);
    expect(layout.overflow).toBe(false);
    expect(svg).toContain('width="400mm" height="300mm"');
  });

  it('geen overloop bij alle varianten met meerdere routes', async () => {
    for (const collection of ['zone2', 'zone3'] as const)
      for (const orientation of ['staand', 'liggend'] as const)
        for (const [files, kind, layout] of [
          [TRIATHLON, 'onderdelen', 'kaart'],
          [STAGES, 'etappes', 'kaart'],
          [STAGES, 'etappes', 'raster'],
        ] as const) {
          const c = await multiConfig([...files], kind, { collection, orientation, layout });
          for (const format of ['30x40', '50x70'] as const) {
            const r = renderPoster(c, posterSizeMm(FORMATS[format], orientation));
            expect(r.layout.overflow, `${collection} ${orientation} ${kind} ${layout} ${format}`).toBe(false);
          }
        }
  });
});

describe('schakelaar aan (lib/features.ts)', () => {
  it('Zone 3 is te kiezen en de server aanvaardt het ontwerp', async () => {
    const { allowedCollection, availableCollections } = await import('@/lib/poster/collection');
    expect(availableCollections()).toEqual(['zone2', 'zone3']);
    expect(allowedCollection('zone3')).toBe('zone3');
    expect(posterConfigSchema.safeParse(await singleConfig('heuvels.gpx', { collection: 'zone3' })).success).toBe(true);
  });
});

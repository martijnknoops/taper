import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkoutSchema, posterConfigSchema } from '@/lib/orders/validation';
import { allowedCollection, availableCollections, withAllowedCollection } from '@/lib/poster/collection';
import { loadDesign, saveDesign } from '@/components/editor/design-storage';
import { MAIN_NAV } from '@/components/site/nav';
import { PAGES } from '@/app/sitemap';
import { PRICES } from '@/lib/pricing';
import { multiConfig, singleConfig, TRIATHLON } from './fixtures';

/**
 * Phase 11b: Zone 3 is parked. With the switch off (forced here, whatever lib/features.ts says) nothing of Zone 3 is
 * reachable: no collection choice, no menu item or sitemap entry, no order. The Zone 3 code itself is tested with the
 * switch on in zone3.test.ts and print-fase11.test.ts.
 */
vi.mock('@/lib/features', () => ({ ZONE3_ENABLED: false }));

const order = (config: unknown) => ({
  design: { config, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
  email: 'geparkeerd@voorbeeld.test',
  billing: { firstName: 'Test', lastName: 'Klimmer', street: 'Heuvelweg', houseNumber: '2', addition: '', postalCode: '4000', city: 'Luik', country: 'BE' },
  isGift: false,
  acceptTerms: true,
});

describe('Zone 3 geparkeerd: de server', () => {
  it('weigert een bestelling met collection zone3, ook met hoogtegegevens', async () => {
    const config = await singleConfig('heuvels.gpx', { collection: 'zone3' });
    const r = checkoutSchema.safeParse(order(config));
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message)).toContain('Deze collectie kan je niet bestellen.');
    expect(posterConfigSchema.safeParse(config).success).toBe(false);
  });

  it('weigert ook Zone 3 met meerdere routes', async () => {
    const config = await multiConfig(TRIATHLON, 'onderdelen', { collection: 'zone3' });
    expect(checkoutSchema.safeParse(order(config)).success).toBe(false);
  });

  it('aanvaardt Zone 2, met één of meerdere routes, staand en liggend', async () => {
    expect(checkoutSchema.safeParse(order(await singleConfig('heuvels.gpx'))).success).toBe(true);
    expect(checkoutSchema.safeParse(order(await singleConfig('heuvels.gpx', { orientation: 'liggend' }))).success).toBe(true);
    expect(posterConfigSchema.safeParse(await multiConfig(TRIATHLON, 'onderdelen')).success).toBe(true);
  });

  it('de Zone 3-prijzen blijven null (pas relevant als Zone 3 terugkomt)', () => {
    for (const v of [...Object.values(PRICES.zone3.poster), ...Object.values(PRICES.zone3.framed)]) expect(v).toBeNull();
  });
});

describe('Zone 3 geparkeerd: de editor valt terug op Zone 2', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('alleen Zone 2 is te kiezen; elke andere collectie (bv. uit ?collectie=zone3) wordt Zone 2', () => {
    expect(availableCollections()).toEqual(['zone2']);
    expect(allowedCollection('zone3')).toBe('zone2');
    expect(allowedCollection('zone2')).toBe('zone2');
    expect(allowedCollection(null)).toBe('zone2');
    expect(allowedCollection('iets')).toBe('zone2');
  });

  it('een opgeslagen ontwerp met zone3 wordt een gewoon Zone 2-ontwerp', async () => {
    const config = await singleConfig('heuvels.gpx', { collection: 'zone3' });
    const plain = withAllowedCollection(config);
    expect(plain.collection).toBe('zone2');
    expect(plain.zone3).toBeUndefined();
    expect(plain.route).toEqual(config.route);
    expect(posterConfigSchema.safeParse(plain).success).toBe(true);

    // Through the real storage used between editor and checkout.
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    saveDesign({ config, product: { format: '30x40', paper: 'mat', frame: 'geen' } });
    const loaded = loadDesign()!;
    expect(loaded.config.collection).toBe('zone2');
    expect(loaded.config.zone3).toBeUndefined();
  });

  it('een Zone 2-ontwerp blijft ongewijzigd', async () => {
    const config = await singleConfig('heuvels.gpx');
    expect(withAllowedCollection(config)).toBe(config);
  });
});

describe('Zone 3 geparkeerd: niet te vinden', () => {
  it('geen menu-item en geen sitemap-regel voor /zone-3', () => {
    expect(MAIN_NAV.map((l) => l.href)).not.toContain('/zone-3');
    expect(MAIN_NAV.map((l) => l.label)).not.toContain('Zone 3');
    expect(PAGES).not.toContain('/zone-3');
    expect(PAGES).toContain('/zone-2');
  });
});

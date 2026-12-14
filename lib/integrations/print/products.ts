import type { Format, Frame, Paper } from '@/lib/pricing';

/**
 * Gelato product UIDs per combination. NOT INVENTED: every value is TODO until phase 8,
 * when they are looked up in the Gelato catalogue with the real key (Product API / dashboard).
 * As long as a value is 'TODO', live/draft calls refuse to send anything; mock dry-runs log the TODO.
 *
 * Zone 2 and Zone 3 use the same posters, so they share these keys (phase 11).
 * Landscape (phase 11): separate keys ending in `-liggend`, because we could not confirm whether Gelato uses a
 * separate product UID for landscape or the same UID with a rotated file (Gelato docs were not reachable from the
 * build container; see docs/beslissingen.md). If it turns out to be the same UID, fill in the same value twice.
 * The print file itself is already landscape (lib/print/pdf.ts).
 */
type Orientation = 'staand' | 'liggend';
type PortraitKey = `${Format}-${Paper}-${'geen-lijst' | 'zwart' | 'eik' | 'wit'}`;
export type ProductKey = PortraitKey | `${PortraitKey}-liggend`;

export function productKey(format: Format, paper: Paper, frame: Frame, orientation: Orientation = 'staand'): ProductKey {
  const f = frame === 'geen' ? 'geen-lijst' : frame === 'eiken' ? 'eik' : frame;
  const key = `${format}-${paper}-${f}` as PortraitKey;
  return orientation === 'liggend' ? `${key}-liggend` : key;
}

export const GELATO_PRODUCT_UIDS: Record<ProductKey, string> = {
  '30x40-mat-geen-lijst': 'TODO',
  '30x40-mat-zwart': 'TODO',
  '30x40-mat-eik': 'TODO',
  '30x40-mat-wit': 'TODO',
  '30x40-zijdeglans-geen-lijst': 'TODO',
  '30x40-zijdeglans-zwart': 'TODO',
  '30x40-zijdeglans-eik': 'TODO',
  '30x40-zijdeglans-wit': 'TODO',
  '50x70-mat-geen-lijst': 'TODO',
  '50x70-mat-zwart': 'TODO',
  '50x70-mat-eik': 'TODO',
  '50x70-mat-wit': 'TODO',
  '50x70-zijdeglans-geen-lijst': 'TODO',
  '50x70-zijdeglans-zwart': 'TODO',
  '50x70-zijdeglans-eik': 'TODO',
  '50x70-zijdeglans-wit': 'TODO',
  '30x40-mat-geen-lijst-liggend': 'TODO',
  '30x40-mat-zwart-liggend': 'TODO',
  '30x40-mat-eik-liggend': 'TODO',
  '30x40-mat-wit-liggend': 'TODO',
  '30x40-zijdeglans-geen-lijst-liggend': 'TODO',
  '30x40-zijdeglans-zwart-liggend': 'TODO',
  '30x40-zijdeglans-eik-liggend': 'TODO',
  '30x40-zijdeglans-wit-liggend': 'TODO',
  '50x70-mat-geen-lijst-liggend': 'TODO',
  '50x70-mat-zwart-liggend': 'TODO',
  '50x70-mat-eik-liggend': 'TODO',
  '50x70-mat-wit-liggend': 'TODO',
  '50x70-zijdeglans-geen-lijst-liggend': 'TODO',
  '50x70-zijdeglans-zwart-liggend': 'TODO',
  '50x70-zijdeglans-eik-liggend': 'TODO',
  '50x70-zijdeglans-wit-liggend': 'TODO',
};

export function productUid(key: ProductKey): string | null {
  const v = GELATO_PRODUCT_UIDS[key];
  return v && v !== 'TODO' ? v : null;
}

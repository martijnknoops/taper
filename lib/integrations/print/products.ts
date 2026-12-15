import type { Format, Frame, Paper } from '@/lib/pricing';

/**
 * Gelato product UIDs per combination. Principle (Martijn, 15 December 2026): everywhere the same Premium paper of
 * 200 gsm, matte or semi-glossy.
 * - mat, no frame:        "Premium Matte Paper Poster"        (200-gsm-80lb-uncoated)
 * - zijdeglans, no frame: "Premium Semi-Glossy Paper Poster"  (200-gsm-80lb-coated-silk)
 * - mat, framed:          "Premium Matte Paper Wooden Framed Poster", Ready-to-hang
 * - zijdeglans, framed:   "Premium Semi-Glossy Paper Wooden Framed Poster", Ready-to-hang
 * - frame colours: zwart = Black, wit = White, eik = Wood (not "Dark wood")
 *
 * The unframed UIDs were supplied by Martijn on 15 December 2026 (looked up by him in the Gelato catalogue) and are
 * checked read-only on /beheer/drukker (dimensions in mm, reference price). The framed UIDs stay 'TODO' until Martijn
 * picks them on that page; as long as a value is 'TODO', live/draft calls refuse to send anything.
 *
 * Zone 2 and Zone 3 use the same posters, so they share these keys (phase 11). Landscape keys end in `-liggend`;
 * Gelato uses a separate UID for landscape (suffix _hor instead of _ver). The print file itself is already landscape
 * (lib/print/pdf.ts).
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
  '30x40-mat-geen-lijst': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-uncoated_4-0_ver',
  '30x40-mat-zwart': 'TODO',
  '30x40-mat-eik': 'TODO',
  '30x40-mat-wit': 'TODO',
  '30x40-zijdeglans-geen-lijst': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-coated-silk_4-0_ver',
  '30x40-zijdeglans-zwart': 'TODO',
  '30x40-zijdeglans-eik': 'TODO',
  '30x40-zijdeglans-wit': 'TODO',
  '50x70-mat-geen-lijst': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-uncoated_4-0_ver',
  '50x70-mat-zwart': 'TODO',
  '50x70-mat-eik': 'TODO',
  '50x70-mat-wit': 'TODO',
  '50x70-zijdeglans-geen-lijst': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-coated-silk_4-0_ver',
  '50x70-zijdeglans-zwart': 'TODO',
  '50x70-zijdeglans-eik': 'TODO',
  '50x70-zijdeglans-wit': 'TODO',
  '30x40-mat-geen-lijst-liggend': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-uncoated_4-0_hor',
  '30x40-mat-zwart-liggend': 'TODO',
  '30x40-mat-eik-liggend': 'TODO',
  '30x40-mat-wit-liggend': 'TODO',
  '30x40-zijdeglans-geen-lijst-liggend': 'flat_300x400-mm-12x16-inch_200-gsm-80lb-coated-silk_4-0_hor',
  '30x40-zijdeglans-zwart-liggend': 'TODO',
  '30x40-zijdeglans-eik-liggend': 'TODO',
  '30x40-zijdeglans-wit-liggend': 'TODO',
  '50x70-mat-geen-lijst-liggend': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-uncoated_4-0_hor',
  '50x70-mat-zwart-liggend': 'TODO',
  '50x70-mat-eik-liggend': 'TODO',
  '50x70-mat-wit-liggend': 'TODO',
  '50x70-zijdeglans-geen-lijst-liggend': 'flat_500x700-mm-20x28-inch_200-gsm-80lb-coated-silk_4-0_hor',
  '50x70-zijdeglans-zwart-liggend': 'TODO',
  '50x70-zijdeglans-eik-liggend': 'TODO',
  '50x70-zijdeglans-wit-liggend': 'TODO',
};

export function productUid(key: ProductKey): string | null {
  const v = GELATO_PRODUCT_UIDS[key];
  return v && v !== 'TODO' ? v : null;
}

/**
 * Reference purchase prices (Gelato product price, excluding shipping, for delivery in Belgium, in euro cent), as given
 * by Martijn on 15 December 2026. ONLY used to compare with Gelato's own price lookup on /beheer/drukker; these are not
 * selling prices (those live only in lib/pricing.ts).
 */
export const GELATO_REFERENCE_COST_BE_CENTS: Record<`${Format}-${Paper}`, number> = {
  '30x40-mat': 1231,
  '50x70-mat': 1602,
  '30x40-zijdeglans': 1172,
  '50x70-zijdeglans': 1527,
};

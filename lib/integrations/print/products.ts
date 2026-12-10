import type { Format, Frame, Paper } from '@/lib/pricing';

/**
 * Gelato product UIDs per combination. NOT INVENTED: every value is TODO until phase 8,
 * when they are looked up in the Gelato catalogue with the real key (Product API / dashboard).
 * As long as a value is 'TODO', live/draft calls refuse to send anything; mock dry-runs log the TODO.
 */
export type ProductKey = `${Format}-${Paper}-${'geen-lijst' | 'zwart' | 'eik' | 'wit'}`;

export function productKey(format: Format, paper: Paper, frame: Frame): ProductKey {
  const f = frame === 'geen' ? 'geen-lijst' : frame === 'eiken' ? 'eik' : frame;
  return `${format}-${paper}-${f}` as ProductKey;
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
};

export function productUid(key: ProductKey): string | null {
  const v = GELATO_PRODUCT_UIDS[key];
  return v && v !== 'TODO' ? v : null;
}

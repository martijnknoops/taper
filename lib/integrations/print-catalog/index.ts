import { env } from '@/lib/env';
import { GELATO_PRODUCT_UIDS, type ProductKey } from '@/lib/integrations/print/products';
import { createGelatoCatalog } from './live';
import { mockCatalogProvider } from './mock';
import type { CatalogProduct, CatalogProvider } from './types';

export type { CatalogProduct, CatalogProvider, CatalogSummary } from './types';

/** Live only with a Gelato key and PRINT_MODE draft or live; otherwise example data (lib/env.ts: no key = mock). */
export function catalogProvider(): CatalogProvider {
  const e = env();
  if (e.modes.print !== 'mock' && e.GELATO_API_KEY) return createGelatoCatalog(e.GELATO_API_KEY);
  return mockCatalogProvider;
}

/** Catalogues that look like posters, to search by default. */
export function isPosterCatalog(uid: string): boolean {
  return /poster/i.test(uid);
}

export interface Candidate extends CatalogProduct {
  catalogUid: string;
  score: number;
}

const FORMAT_TOKENS: Record<string, RegExp> = {
  '30x40': /(^|[^0-9])(300\s*x\s*400|400\s*x\s*300|30\s*x\s*40|40\s*x\s*30)([^0-9]|$)/,
  '50x70': /(^|[^0-9])(500\s*x\s*700|700\s*x\s*500|50\s*x\s*70|70\s*x\s*50)([^0-9]|$)/,
};
const FRAME_TOKENS: Record<string, RegExp> = { zwart: /black|zwart/, wit: /white|wit/, eik: /oak|eik|natural/ };
// Word-ish boundaries: "PaperFormat" must not count as "mat".
const PAPER_TOKENS: Record<string, RegExp> = {
  mat: /(^|[^a-z])(matt?e?|uncoated)([^a-z]|$)/,
  zijdeglans: /silk|satin|semi[-_ ]?gloss|zijdeglans/,
};

/**
 * Ranks catalogue products for one of our product keys (lib/integrations/print/products.ts). Only an aid for Martijn:
 * the page shows the attributes, he chooses. Required: the right size, and a frame exactly when the key has one.
 * Bonus points for frame colour, paper and orientation (ver = staand, hor = liggend).
 */
export function candidatesFor(key: ProductKey, products: (CatalogProduct & { catalogUid: string })[], max = 8): Candidate[] {
  const [format, paper, ...rest] = key.split('-');
  const liggend = rest[rest.length - 1] === 'liggend';
  const frame = rest.filter((r) => r !== 'liggend').join('-'); // geen-lijst | zwart | eik | wit
  const out: Candidate[] = [];
  for (const p of products) {
    const text = `${p.catalogUid} ${p.productUid} ${Object.entries(p.attributes).map(([k, v]) => `${k}=${v}`).join(' ')}`.toLowerCase();
    if (!FORMAT_TOKENS[format!]!.test(text)) continue;
    const framed = /frame/.test(text);
    if ((frame === 'geen-lijst') === framed) continue;
    const frameText = Object.entries(p.attributes)
      .filter(([k]) => /frame/i.test(k))
      .map(([, v]) => v)
      .join(' ')
      .toLowerCase() || p.productUid.toLowerCase();
    let score = 3;
    if (frame !== 'geen-lijst' && FRAME_TOKENS[frame]?.test(frameText)) score += 2;
    if (PAPER_TOKENS[paper!]?.test(text)) score += 1;
    const orientation = Object.entries(p.attributes).find(([k]) => /orientation/i.test(k))?.[1]?.toLowerCase();
    if (orientation) score += (liggend ? /hor|land/.test(orientation) : /ver|port/.test(orientation)) ? 1 : -2;
    out.push({ ...p, score });
  }
  return out.sort((a, b) => b.score - a.score || a.productUid.localeCompare(b.productUid)).slice(0, max);
}

export const PRODUCT_KEYS = Object.keys(GELATO_PRODUCT_UIDS) as ProductKey[];

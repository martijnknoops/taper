import { env } from '@/lib/env';
import { FORMATS, type Format, type Paper } from '@/lib/pricing';
import { GELATO_PRODUCT_UIDS, GELATO_REFERENCE_COST_BE_CENTS, type ProductKey } from '@/lib/integrations/print/products';
import { createGelatoCatalog } from './live';
import { mockCatalogProvider } from './mock';
import type { AttributeFilters, CatalogInfo, CatalogProduct, CatalogProvider, Dimension } from './types';

export type { AttributeFilters, CatalogInfo, CatalogProduct, CatalogProvider, CatalogSummary, PriceRow } from './types';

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

export const PRODUCT_KEYS = Object.keys(GELATO_PRODUCT_UIDS) as ProductKey[];

/* ------------------------------------------------------------------ key parsing */

export interface KeyParts {
  format: Format;
  paper: Paper;
  /** null = no frame. */
  frame: 'zwart' | 'wit' | 'eik' | null;
  liggend: boolean;
}

export function parseKey(key: ProductKey): KeyParts {
  const [format, paper, ...rest] = key.split('-');
  const liggend = rest[rest.length - 1] === 'liggend';
  const f = rest.filter((r) => r !== 'liggend').join('-');
  return { format: format as Format, paper: paper as Paper, frame: f === 'geen-lijst' ? null : (f as KeyParts['frame']), liggend };
}

/* ------------------------------------------------------------------ attribute matching */

/** Size as Gelato writes it in value UIDs, e.g. "300x400-mm" (either order accepted). */
const mmRe = (f: Format) => {
  const { widthMm: w, heightMm: h } = FORMATS[f];
  return new RegExp(`(^|[^0-9])(${w}x${h}|${h}x${w})-?mm`, 'i');
};
/** The trap: "30x40-inch" is a 76 × 102 cm product, not 30 × 40 cm. */
export const INCH_TRAP = /(^|[^0-9])30x40-?inch/i;
const READY_TO_HANG = /ready[-_ ]?to[-_ ]?hang/i;
const FRAME_COLOURS: Record<'zwart' | 'wit' | 'eik', string> = { zwart: 'black', wit: 'white', eik: 'wood' };
const norm = (s: string) => s.trim().toLowerCase().replace(/[-_]+/g, ' ');

export interface LabelledValue {
  attributeUid: string;
  attributeTitle: string;
  valueUid: string;
  valueTitle: string;
}

/** Product attributes with the titles from the catalogue (falls back to the UIDs when the catalogue has no title). */
export function labelAttributes(p: CatalogProduct, catalog: CatalogInfo | null): LabelledValue[] {
  return Object.entries(p.attributes).map(([k, v]) => {
    const attr = catalog?.attributes.find((a) => a.uid === k);
    return { attributeUid: k, attributeTitle: attr?.title || k, valueUid: v, valueTitle: attr?.values.find((x) => x.uid === v)?.title || v };
  });
}

const valueText = (v: LabelledValue) => `${v.valueUid} ${v.valueTitle}`;

/** Paper weight in gsm from the attribute values ("200-gsm-80lb-uncoated", "200 g/m²"), or null. */
export function paperGsm(values: LabelledValue[], productUid = ''): number | null {
  for (const t of [...values.map(valueText), productUid]) {
    const m = t.match(/(^|[^0-9])(\d{2,3})\s*-?\s*(gsm|g\/m²|g\/m2)/i);
    if (m) return Number(m[2]);
  }
  return null;
}

type Check = 'formaat' | 'lijst' | 'papier' | 'gewicht' | 'kleur' | 'ophanging' | 'richting';
export const CHECK_LABELS: Record<Check, string> = {
  formaat: 'formaat in mm',
  lijst: 'met/zonder lijst',
  papier: 'papiersoort',
  gewicht: '200 gsm',
  kleur: 'lijstkleur',
  ophanging: 'Ready-to-hang',
  richting: 'staand/liggend',
};

export interface Candidate {
  productUid: string;
  catalogUid: string;
  values: LabelledValue[];
  gsm: number | null;
  /** Checks this product fails. Empty = exact match. */
  missing: Check[];
  inchTrap: boolean;
}

export type ProductWithCatalog = CatalogProduct & { catalogUid: string };

function evaluate(key: ProductKey, p: ProductWithCatalog, catalog: CatalogInfo | null): Candidate {
  const k = parseKey(key);
  const values = labelAttributes(p, catalog);
  const all = [p.productUid, p.catalogUid, ...values.map((v) => `${v.attributeUid} ${v.attributeTitle} ${valueText(v)}`)].join(' ');
  const missing: Check[] = [];

  if (!values.some((v) => mmRe(k.format).test(valueText(v))) && !mmRe(k.format).test(p.productUid)) missing.push('formaat');

  const frameAttr = values.filter((v) => /frame/i.test(`${v.attributeUid} ${v.attributeTitle}`));
  const framed =
    frameAttr.some((v) => !/^(none|no[-_ ]?frame|0)$/i.test(v.valueUid)) || /frame/i.test(p.productUid) || /frame/i.test(p.catalogUid);
  if (framed !== (k.frame !== null)) missing.push('lijst');

  const paperText = values.map(valueText).join(' ') + ' ' + p.productUid;
  const silk = /coated[-_ ]?silk|silk|semi[-_ ]?gloss/i.test(paperText);
  const matte = /uncoated|(^|[^a-z])matte?([^a-z]|$)/i.test(paperText) && !silk;
  if (k.paper === 'mat' ? !matte : !silk) missing.push('papier');

  const gsm = paperGsm(values, p.productUid);
  if (gsm !== 200) missing.push('gewicht');

  if (k.frame) {
    const colourAttr = values.filter((v) => /colou?r/i.test(`${v.attributeUid} ${v.attributeTitle}`));
    const want = FRAME_COLOURS[k.frame];
    if (!colourAttr.some((v) => norm(v.valueTitle) === want || norm(v.valueUid) === want)) missing.push('kleur');
    if (!READY_TO_HANG.test(all)) missing.push('ophanging');
  }

  const orientation = values.find((v) => /orientation/i.test(`${v.attributeUid} ${v.attributeTitle}`));
  const oText = orientation ? valueText(orientation) : p.productUid.match(/_(ver|hor)$/)?.[1] ?? '';
  if (!(k.liggend ? /(^|[^a-z])(hor|landscape)/i.test(oText) : /(^|[^a-z])(ver|portrait)/i.test(oText))) missing.push('richting');

  return { productUid: p.productUid, catalogUid: p.catalogUid, values, gsm, missing, inchTrap: INCH_TRAP.test(all) };
}

export interface KeyCandidates {
  /** Products that pass every check. */
  exact: Candidate[];
  /** Only when there is no exact match: right size and frame/no frame, closest first, with what is missing. */
  near: Candidate[];
}

/**
 * Candidates for one Taper key (lib/integrations/print/products.ts). Only an aid for Martijn: he chooses.
 * Exact = size in mm, frame or not, paper type, 200 gsm, frame colour (Black/White/Wood exactly), Ready-to-hang and
 * orientation all match. A product whose attributes mention "30x40-inch" is never a candidate for 30x40.
 */
export function candidatesFor(key: ProductKey, products: ProductWithCatalog[], catalogs: Record<string, CatalogInfo | null> = {}, maxNear = 4): KeyCandidates {
  const evaluated = products.map((p) => evaluate(key, p, catalogs[p.catalogUid] ?? null)).filter((c) => !c.inchTrap);
  const byUid = (a: Candidate, b: Candidate) => a.productUid.localeCompare(b.productUid);
  const exact = evaluated.filter((c) => c.missing.length === 0).sort(byUid);
  const near = exact.length
    ? []
    : evaluated
        .filter((c) => !c.missing.includes('formaat') && !c.missing.includes('lijst'))
        .sort((a, b) => a.missing.length - b.missing.length || byUid(a, b))
        .slice(0, maxNear);
  return { exact, near };
}

/* ------------------------------------------------------------------ search filters */

/**
 * attributeFilters to narrow a catalogue search to our two sizes (in mm) and 200 gsm paper. The attribute and value
 * UIDs are read from the catalogue itself (GET /v3/catalogs/{uid}); an attribute is only filtered on when the
 * catalogue has it. Returns {} when nothing is recognisable: then the search simply pages through everything.
 */
export function narrowingFilters(catalog: CatalogInfo | null): AttributeFilters {
  const filters: AttributeFilters = {};
  if (!catalog) return filters;
  for (const a of catalog.attributes) {
    const text = (v: { uid: string; title: string }) => `${v.uid} ${v.title}`;
    const sizes = a.values.filter((v) => (mmRe('30x40').test(text(v)) || mmRe('50x70').test(text(v))) && !INCH_TRAP.test(text(v)));
    if (sizes.length) {
      filters[a.uid] = sizes.map((v) => v.uid);
      continue;
    }
    const papers = a.values.filter((v) => /(^|[^0-9])200\s*-?\s*(gsm|g\/m)/i.test(text(v)));
    if (papers.length) filters[a.uid] = papers.map((v) => v.uid);
  }
  return filters;
}

export interface CatalogSearch {
  catalog: CatalogInfo | null;
  filters: AttributeFilters;
  products: CatalogProduct[];
  /** True when the filtered search found nothing and we fell back to all products. */
  fellBack: boolean;
  pages: number;
  truncated: boolean;
  error: string | null;
}

/** Reads one catalogue: attributes first, then a filtered search; if that finds nothing, every page without filters. */
export async function searchCatalog(provider: CatalogProvider, catalogUid: string): Promise<CatalogSearch> {
  const info = await provider.getCatalog(catalogUid);
  const catalog = info.ok ? info.data : null;
  const filters = narrowingFilters(catalog);
  let res = await provider.searchProducts(catalogUid, filters);
  let pages = res.pages;
  let fellBack = false;
  if (res.ok && res.data.length === 0 && Object.keys(filters).length) {
    res = await provider.searchProducts(catalogUid, {});
    pages += res.pages;
    fellBack = true;
  }
  return { catalog, filters, products: res.data, fellBack, pages, truncated: res.truncated, error: res.error ?? (info.ok ? null : info.error) };
}

/* ------------------------------------------------------------------ verification of chosen codes */

export interface CodeCheck {
  key: ProductKey;
  productUid: string;
  inchWarning: boolean;
  /** Width × height in mm as Gelato reports them, or null. */
  sizeMm: { width: number; height: number } | null;
  sizeNote: string | null;
  sizeOk: boolean | null;
  orientationOk: boolean | null;
  referenceCents: number | null;
  gelatoCents: number | null;
  priceNote: string | null;
  priceDeltaCents: number | null;
}

const dim = (dims: Record<string, Dimension> | undefined, name: RegExp) => Object.entries(dims ?? {}).find(([k]) => name.test(k))?.[1] ?? null;
const toMm = (d: Dimension) => {
  const u = d.unit.toLowerCase();
  if (u === 'mm' || u === '') return d.value;
  if (u === 'cm') return d.value * 10;
  if (u === 'm') return d.value * 1000;
  if (u === 'in' || u === 'inch' || u === 'inches') return d.value * 25.4;
  return null;
};

/** Read-only check of one filled-in code: product details and the price lookup. Never creates an order. */
export async function checkCode(provider: CatalogProvider, key: ProductKey, productUid: string): Promise<CodeCheck> {
  const k = parseKey(key);
  const out: CodeCheck = {
    key,
    productUid,
    inchWarning: INCH_TRAP.test(productUid),
    sizeMm: null,
    sizeNote: null,
    sizeOk: null,
    orientationOk: null,
    referenceCents: k.frame === null ? GELATO_REFERENCE_COST_BE_CENTS[`${k.format}-${k.paper}`] : null,
    gelatoCents: null,
    priceNote: null,
    priceDeltaCents: null,
  };

  const [prod, prices] = await Promise.all([provider.getProduct(productUid), provider.getPrices(productUid, 'BE', 'EUR')]);

  if (!prod.ok || !prod.data) out.sizeNote = `Product niet opgehaald: ${prod.error ?? 'onbekend product'}`;
  else {
    if (Object.values(prod.data.attributes).some((v) => INCH_TRAP.test(v))) out.inchWarning = true;
    const w = dim(prod.data.dimensions, /^width$/i);
    const h = dim(prod.data.dimensions, /^height$/i);
    const wm = w && toMm(w);
    const hm = h && toMm(h);
    if (wm == null || hm == null) {
      out.sizeNote = `Gelato gaf geen breedte/hoogte in een bekende eenheid${prod.data.dimensions ? ` (${Object.entries(prod.data.dimensions).map(([n, d]) => `${n} ${d.value} ${d.unit}`).join(', ')})` : ''}.`;
    } else {
      out.sizeMm = { width: Math.round(wm * 10) / 10, height: Math.round(hm * 10) / 10 };
      const { widthMm, heightMm } = FORMATS[k.format];
      const [a, b] = [out.sizeMm.width, out.sizeMm.height].sort((x, y) => x - y);
      out.sizeOk = a === widthMm && b === heightMm;
      out.orientationOk = out.sizeMm.width === out.sizeMm.height ? null : k.liggend ? out.sizeMm.width > out.sizeMm.height : out.sizeMm.width < out.sizeMm.height;
    }
  }

  if (!prices.ok) out.priceNote = `Prijs niet opgehaald: ${prices.error}`;
  else {
    const row = prices.data.find((r) => r.quantity === 1 && (!r.country || r.country === 'BE') && r.currency.toUpperCase() === 'EUR');
    if (!row) out.priceNote = 'Gelato gaf geen prijs voor 1 stuk in EUR voor België.';
    else {
      out.gelatoCents = Math.round(row.price * 100);
      if (out.referenceCents !== null) out.priceDeltaCents = out.gelatoCents - out.referenceCents;
    }
  }
  return out;
}

/** The codes that are filled in (not 'TODO'), in key order. */
export function filledCodes(): { key: ProductKey; productUid: string }[] {
  return PRODUCT_KEYS.flatMap((key) => {
    const v = GELATO_PRODUCT_UIDS[key];
    return v && v !== 'TODO' ? [{ key, productUid: v }] : [];
  });
}

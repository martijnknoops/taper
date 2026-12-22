import { env } from '@/lib/env';
import { FORMATS, type Format, type Paper } from '@/lib/pricing';
import { GELATO_PRODUCT_UIDS, referenceCostCents, type ProductKey } from '@/lib/integrations/print/products';
import { createGelatoCatalog } from './live';
import { mockCatalogProvider } from './mock';
import type { AttributeFilters, CatalogInfo, CatalogProduct, CatalogProvider, Dimension, RequestFailure } from './types';

export type { AttributeFilters, RequestFailure, CatalogInfo, CatalogProduct, CatalogProvider, CatalogSummary, PriceRow } from './types';

/** Live only with a Gelato key and PRINT_MODE draft or live; otherwise example data (lib/env.ts: no key = mock). */
export function catalogProvider(): CatalogProvider {
  const e = env();
  if (e.printModes.gelato !== 'mock' && e.GELATO_API_KEY) return createGelatoCatalog(e.GELATO_API_KEY);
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
/** Ready-to-hang framed posters live in this Gelato catalogue (confirmed by Martijn on the preview, 16 December 2026). */
export const READY_TO_HANG_CATALOG = 'mounted-framed-posters';
/** Gelato colour value per Taper frame; eik = natural-wood (customers see "naturel hout"). */
const FRAME_COLOURS: Record<'zwart' | 'wit' | 'eik', string> = { zwart: 'black', wit: 'white', eik: 'natural wood' };
/** Products we never propose: not orderable any more, or an aluminium frame. */
const INACTIVE = /deactivated|deprecated/i;
const ALUMINIUM = /alumin/i;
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
  ophanging: `Ready-to-hang (catalogus ${READY_TO_HANG_CATALOG})`,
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
  /** Deactivated/Deprecated or aluminium: never shown. */
  excluded: boolean;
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
    const byAttr = colourAttr.some((v) => norm(v.valueTitle) === want || norm(v.valueUid) === want);
    const byUid = new RegExp(`(^|_)frc_${want.replace(/ /g, '-')}(_|$)`, 'i').test(p.productUid);
    if (!byAttr && !byUid) missing.push('kleur');
    if (p.catalogUid !== READY_TO_HANG_CATALOG) missing.push('ophanging');
  }

  const orientation = values.find((v) => /orientation/i.test(`${v.attributeUid} ${v.attributeTitle}`));
  const oText = orientation ? valueText(orientation) : p.productUid.match(/_(ver|hor)$/)?.[1] ?? '';
  if (!(k.liggend ? /(^|[^a-z])(hor|landscape)/i.test(oText) : /(^|[^a-z])(ver|portrait)/i.test(oText))) missing.push('richting');

  const status = values.filter((v) => /status/i.test(`${v.attributeUid} ${v.attributeTitle}`)).map(valueText).join(' ') + ` ${p.status ?? ''}`;
  const excluded = INACTIVE.test(status) || ALUMINIUM.test(values.map(valueText).join(' ') + ' ' + p.productUid);
  return { productUid: p.productUid, catalogUid: p.catalogUid, values, gsm, missing, inchTrap: INCH_TRAP.test(all), excluded };
}

export interface KeyCandidates {
  /** Products that pass every check. */
  exact: Candidate[];
  /** Only when there is no exact match: right size and frame/no frame, closest first, with what is missing. */
  near: Candidate[];
}

/**
 * Candidates for one Taper key (lib/integrations/print/products.ts). Only an aid for Martijn: he chooses.
 * Exact = size in mm, frame or not, paper type, 200 gsm, frame colour (black/white/natural-wood exactly), Ready-to-hang
 * (= catalogue mounted-framed-posters) and orientation all match. Never shown: "30x40-inch", Deactivated/Deprecated
 * products and aluminium frames.
 */
export function candidatesFor(key: ProductKey, products: ProductWithCatalog[], catalogs: Record<string, CatalogInfo | null> = {}, maxNear = 4): KeyCandidates {
  const evaluated = products.map((p) => evaluate(key, p, catalogs[p.catalogUid] ?? null)).filter((c) => !c.inchTrap && !c.excluded);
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

/**
 * How the products were read:
 * - filter: Gelato searched with our filters;
 * - zonder-filter: the catalogue has no recognisable size/paper attributes, so everything was read;
 * - zonder-filter-geen-resultaat: the filtered search found nothing, so everything was read and filtered in code;
 * - zonder-filter-na-fout: the filtered search gave a 4xx, so everything was read and filtered in code.
 */
export type SearchMethod = 'filter' | 'zonder-filter' | 'zonder-filter-geen-resultaat' | 'zonder-filter-na-fout';

export const SEARCH_METHOD_LABELS: Record<SearchMethod, string> = {
  filter: 'zoeken met filters bij Gelato',
  'zonder-filter': 'alle producten gelezen (geen filter mogelijk)',
  'zonder-filter-geen-resultaat': 'filter vond niets: alle producten gelezen en in de code gefilterd',
  'zonder-filter-na-fout': 'filter gaf een fout: alle producten gelezen en in de code gefilterd',
};

export interface CatalogSearch {
  catalog: CatalogInfo | null;
  filters: AttributeFilters;
  products: CatalogProduct[];
  /** Products read from Gelato before filtering in code (equal to products.length for method 'filter'). */
  read: number;
  method: SearchMethod;
  pages: number;
  truncated: boolean;
  /** Final error, if the catalogue could not be read at all (or only partly). */
  error: string | null;
  failure: RequestFailure | null;
  /** The error of the filtered search that made us fall back; shown so the cause can be fixed. */
  filterFailure: RequestFailure | null;
}

/** Same narrowing as the Gelato filter, in code: a product is dropped only when it has the attribute with another value. */
export function applyFilters(products: CatalogProduct[], filters: AttributeFilters): CatalogProduct[] {
  return products.filter((p) => Object.entries(filters).every(([k, vs]) => !(k in p.attributes) || vs.includes(p.attributes[k]!)));
}

/**
 * Reads one catalogue: attributes first, then a filtered search. If that gives a 4xx or nothing, every page without
 * filters (limit/offset until the last page), then the same filters applied in code.
 */
export async function searchCatalog(provider: CatalogProvider, catalogUid: string): Promise<CatalogSearch> {
  const info = await provider.getCatalog(catalogUid);
  const catalog = info.ok ? info.data : null;
  const filters = narrowingFilters(catalog);
  const hasFilters = Object.keys(filters).length > 0;
  const infoFailure = info.ok ? null : (info.failure ?? null);

  const first = await provider.searchProducts(catalogUid, filters);
  const status = first.failure?.status ?? null;
  const clientError = !first.ok && status !== null && status >= 400 && status < 500;
  const empty = first.ok && first.data.length === 0;

  if (!hasFilters || (!clientError && !empty)) {
    return {
      catalog,
      filters,
      products: first.data,
      read: first.data.length,
      method: hasFilters ? 'filter' : 'zonder-filter',
      pages: first.pages,
      truncated: first.truncated,
      error: first.error ?? (info.ok ? null : info.error),
      failure: first.failure ?? infoFailure,
      filterFailure: null,
    };
  }

  const all = await provider.searchProducts(catalogUid, {});
  return {
    catalog,
    filters,
    products: applyFilters(all.data, filters),
    read: all.data.length,
    method: clientError ? 'zonder-filter-na-fout' : 'zonder-filter-geen-resultaat',
    pages: first.pages + all.pages,
    truncated: all.truncated,
    error: all.error,
    failure: all.failure ?? null,
    filterFailure: first.failure ?? null,
  };
}

/* ------------------------------------------------------------------ verification of chosen codes */

export interface CodeCheck {
  key: ProductKey;
  productUid: string;
  inchWarning: boolean;
  /** false = Gelato answered 4xx (unknown code); null = could not tell (mock, time-out, 5xx). */
  exists: boolean | null;
  existsNote: string | null;
  /** ProductStatus as Gelato reports it, or null when absent. */
  status: string | null;
  /** True only for "activated". */
  isActivated: boolean;
  /** Width × height in mm as Gelato reports them, or null. */
  sizeMm: { width: number; height: number } | null;
  sizeNote: string | null;
  /** Unframed: must be exact. Framed: true when exact, null when Gelato reports the outer frame size. */
  sizeOk: boolean | null;
  orientationOk: boolean | null;
  /** Framed only: frame and poster size in the code (frs_/pf_) match the format. */
  sizeInCodeOk: boolean | null;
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
  const mm = `${FORMATS[k.format].widthMm}x${FORMATS[k.format].heightMm}-mm`;
  const out: CodeCheck = {
    key,
    productUid,
    inchWarning: INCH_TRAP.test(productUid),
    exists: null,
    existsNote: null,
    status: null,
    isActivated: false,
    sizeMm: null,
    sizeNote: null,
    sizeOk: null,
    orientationOk: null,
    sizeInCodeOk: k.frame ? productUid.includes(`frs_${mm}_`) && productUid.includes(`pf_${mm}_`) : null,
    referenceCents: referenceCostCents(key),
    gelatoCents: null,
    priceNote: null,
    priceDeltaCents: null,
  };

  const [prod, prices] = await Promise.all([provider.getProduct(productUid), provider.getPrices(productUid, 'BE', 'EUR')]);

  if (!prod.ok || !prod.data) {
    const st = prod.failure?.status ?? null;
    if (st !== null && st >= 400 && st < 500) {
      out.exists = false;
      out.existsNote = `Bestaat niet bij Gelato (HTTP ${st}).`;
    } else out.existsNote = `Niet na te gaan: ${prod.error ?? 'onbekend product'}`;
  } else {
    out.exists = true;
    out.status = prod.data.status ?? null;
    out.isActivated = (out.status ?? '').trim().toLowerCase() === 'activated';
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
      const [a = 0, b = 0] = [out.sizeMm.width, out.sizeMm.height].sort((x, y) => x - y);
      const exact = a === widthMm && b === heightMm;
      if (exact || !k.frame) out.sizeOk = exact;
      else {
        out.sizeOk = a > widthMm && b > heightMm ? null : false;
        if (out.sizeOk === null) out.sizeNote = 'Buitenmaat van de lijst; het posterformaat staat in de code.';
      }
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

/** A code is "red" when it does not exist, is not activated, has the wrong size, or warns about inches. */
export function codeCheckFailed(c: CodeCheck): boolean {
  return c.exists === false || (c.exists === true && !c.isActivated) || c.sizeOk === false || c.sizeInCodeOk === false || c.inchWarning;
}

/** The codes that are filled in (not 'TODO'), in key order. */
export function filledCodes(): { key: ProductKey; productUid: string }[] {
  return PRODUCT_KEYS.flatMap((key) => {
    const v = GELATO_PRODUCT_UIDS[key];
    return v && v !== 'TODO' ? [{ key, productUid: v }] : [];
  });
}

/* ------------------------------------------------------------------ manual check of one code */

/** Product UIDs are letters, digits, dots, dashes and underscores; anything else is refused before calling Gelato. */
export const PRODUCT_UID_RE = /^[A-Za-z0-9._-]{3,200}$/;

export interface CodeInspection {
  productUid: string;
  /** Null when the input is not a plausible product UID (then Gelato is not called). */
  invalid: string | null;
  inchWarning: boolean;
  attributes: Record<string, string>;
  /** Attributes that describe paper, frame colour and assembly, picked by their names as Gelato returns them. */
  highlights: { label: 'papier' | 'lijstkleur' | 'assemblage' | 'formaat' | 'richting'; attribute: string; value: string }[];
  gsm: number | null;
  sizeMm: { width: number; height: number } | null;
  dimensions: Record<string, Dimension>;
  productError: string | null;
  productFailure: RequestFailure | null;
  priceCents: number | null;
  priceNote: string | null;
  priceFailure: RequestFailure | null;
}

const HIGHLIGHTS: [CodeInspection['highlights'][number]['label'], RegExp][] = [
  ['formaat', /format|size/i],
  ['papier', /paper|coating|substrate/i],
  ['lijstkleur', /frame.*colou?r|colou?r/i],
  ['assemblage', /assembl|hang|mount/i],
  ['richting', /orientation/i],
];

/** Read-only look at any product UID: product details and the BE price. Never creates an order. */
export async function inspectCode(provider: CatalogProvider, raw: string): Promise<CodeInspection> {
  const productUid = raw.trim();
  const out: CodeInspection = {
    productUid,
    invalid: null,
    inchWarning: INCH_TRAP.test(productUid),
    attributes: {},
    highlights: [],
    gsm: null,
    sizeMm: null,
    dimensions: {},
    productError: null,
    productFailure: null,
    priceCents: null,
    priceNote: null,
    priceFailure: null,
  };
  if (!PRODUCT_UID_RE.test(productUid)) {
    out.invalid = 'Dit lijkt geen product-UID (alleen letters, cijfers, punt, streepje en liggend streepje).';
    return out;
  }
  const [prod, prices] = await Promise.all([provider.getProduct(productUid), provider.getPrices(productUid, 'BE', 'EUR')]);
  if (!prod.ok || !prod.data) {
    out.productError = prod.error ?? 'Onbekend product.';
    out.productFailure = prod.failure ?? null;
  } else {
    out.attributes = prod.data.attributes;
    out.dimensions = prod.data.dimensions ?? {};
    for (const [label, re] of HIGHLIGHTS) {
      for (const [k, v] of Object.entries(prod.data.attributes)) {
        if (re.test(k) && !out.highlights.some((h) => h.attribute === k)) out.highlights.push({ label, attribute: k, value: v });
      }
    }
    out.gsm = paperGsm(
      Object.entries(prod.data.attributes).map(([k, v]) => ({ attributeUid: k, attributeTitle: k, valueUid: v, valueTitle: v })),
      productUid,
    );
    if (Object.values(prod.data.attributes).some((v) => INCH_TRAP.test(v))) out.inchWarning = true;
    const w = dim(prod.data.dimensions, /^width$/i);
    const h = dim(prod.data.dimensions, /^height$/i);
    const wm = w && toMm(w);
    const hm = h && toMm(h);
    if (wm != null && hm != null) out.sizeMm = { width: Math.round(wm * 10) / 10, height: Math.round(hm * 10) / 10 };
  }
  if (!prices.ok) {
    out.priceNote = `Prijs niet opgehaald: ${prices.error}`;
    out.priceFailure = prices.failure ?? null;
  } else {
    const row = prices.data.find((r) => r.quantity === 1 && (!r.country || r.country === 'BE') && r.currency.toUpperCase() === 'EUR');
    if (row) out.priceCents = Math.round(row.price * 100);
    else out.priceNote = 'Gelato gaf geen prijs voor 1 stuk in EUR voor België.';
  }
  return out;
}

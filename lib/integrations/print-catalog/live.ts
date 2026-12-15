import type { CatalogAttribute, RequestFailure, CatalogInfo, CatalogProduct, CatalogProvider, CatalogSummary, Dimension, PriceRow } from './types';

/**
 * Gelato Product API v3, read-only, header X-API-KEY (same key as the order API). Only GET calls and the product
 * search (a POST that reads); never anything under order.gelatoapis.com.
 *
 * Docs (looked up 15 December 2026; the pages themselves answer 403 to automated reads from the build container, so the
 * shapes below come from the official pages' search excerpts and the parsing stays tolerant):
 * - List catalogs:   GET  /v3/catalogs                                   https://dashboard.gelato.com/docs/products/catalog/list/
 * - Get catalog:     GET  /v3/catalogs/{catalogUid}                      https://dashboard.gelato.com/docs/products/catalog/get/
 *                    → productAttributes[{ productAttributeUid, title, values[{ productAttributeValueUid, title }] }]
 * - Search products: POST /v3/catalogs/{catalogUid}/products:search      https://dashboard.gelato.com/docs/products/product/search/
 *                    body { attributeFilters: { <productAttributeUid>: [<valueUid>, ...] }, limit, offset }
 *                    → { products: [{ productUid, attributes, dimensions: { Width: { value, measureUnit }, ... } }] }
 * - Get product:     GET  /v3/products/{productUid}                      https://dashboard.gelato.com/docs/products/product/get/
 * - Product prices:  GET  /v3/products/{productUid}/prices?country=&currency=   https://dashboard.gelato.com/docs/products/prices/
 *                    → [{ productUid, country, quantity, price, currency, pageCount }]
 * No retries; a time-out simply shows an error on the page.
 */
export const GELATO_PRODUCT_API = 'https://product.gelatoapis.com/v3';
const TIMEOUT_MS = 15_000;
/**
 * Page size 100: proven to work against the live API (phase 12). A docs excerpt mentioned 500 as maximum, but on the
 * preview every search with limit 500 answered HTTP 400 (16 December 2026), so we stay with what works.
 */
export const SEARCH_PAGE = 100;
/** Safety cap only (20 000 products); shown on the page when hit. */
const MAX_PAGES = 200;
const BODY_MAX = 500;

export function createGelatoCatalog(apiKey: string, fetcher: typeof fetch = fetch): CatalogProvider {
  type Fail = { ok: false; error: string; failure: RequestFailure };
  const mask = (t: string) => (apiKey ? t.split(apiKey).join('***') : t);
  async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ ok: true; json: unknown } | Fail> {
    const url = `${GELATO_PRODUCT_API}${path}`;
    const request = { method, url, body: body ?? null };
    try {
      const res = await fetcher(url, {
        method,
        headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        const text = mask(await res.text().catch(() => '')).slice(0, BODY_MAX);
        return { ok: false, error: `Gelato antwoordde HTTP ${res.status}`, failure: { status: res.status, responseBody: text, request } };
      }
      return { ok: true, json: await res.json() };
    } catch (e) {
      const msg = mask(e instanceof Error ? e.message : String(e));
      return { ok: false, error: msg, failure: { status: null, responseBody: msg.slice(0, BODY_MAX), request } };
    }
  }

  return {
    mode: 'live',
    async listCatalogs() {
      const r = await call('GET', '/catalogs');
      if (!r.ok) return { ok: false, data: [], error: r.error, failure: r.failure };
      return { ok: true, data: parseCatalogs(r.json), error: null };
    },
    async getCatalog(catalogUid) {
      const r = await call('GET', `/catalogs/${encodeURIComponent(catalogUid)}`);
      if (!r.ok) return { ok: false, data: null, error: r.error, failure: r.failure };
      return { ok: true, data: parseCatalog(r.json, catalogUid), error: null };
    },
    async searchProducts(catalogUid, filters) {
      const products: CatalogProduct[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const r = await call('POST', `/catalogs/${encodeURIComponent(catalogUid)}/products:search`, {
          attributeFilters: filters,
          limit: SEARCH_PAGE,
          offset: page * SEARCH_PAGE,
        });
        if (!r.ok) return { ok: false, data: products, error: r.error, failure: r.failure, pages: page + 1, truncated: false };
        const batch = parseProducts(r.json);
        products.push(...batch);
        if (batch.length < SEARCH_PAGE) return { ok: true, data: products, error: null, pages: page + 1, truncated: false };
      }
      return { ok: true, data: products, error: null, pages: MAX_PAGES, truncated: true };
    },
    async getProduct(productUid) {
      const r = await call('GET', `/products/${encodeURIComponent(productUid)}`);
      if (!r.ok) return { ok: false, data: null, error: r.error, failure: r.failure };
      const [p] = parseProducts({ products: [r.json] });
      return { ok: true, data: p ?? null, error: null };
    },
    async getPrices(productUid, country, currency) {
      const q = new URLSearchParams({ country, currency });
      const r = await call('GET', `/products/${encodeURIComponent(productUid)}/prices?${q}`);
      if (!r.ok) return { ok: false, data: [], error: r.error, failure: r.failure };
      return { ok: true, data: parsePrices(r.json), error: null };
    },
  };
}

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const listOf = (o: unknown, ...keys: string[]): Record<string, unknown>[] => {
  if (Array.isArray(o)) return o as Record<string, unknown>[];
  for (const k of keys) {
    const v = (o as Record<string, unknown> | null)?.[k];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
  }
  return [];
};

/** Accepts `{ data: [...] }`, `{ catalogs: [...] }` or a bare array. */
export function parseCatalogs(json: unknown): CatalogSummary[] {
  return listOf(json, 'data', 'catalogs')
    .map((c) => ({ catalogUid: str(c?.catalogUid) ?? str(c?.uid) ?? '', title: str(c?.title) ?? str(c?.name) ?? '' }))
    .filter((c) => c.catalogUid);
}

/** GET /v3/catalogs/{uid}: `productAttributes` with `productAttributeUid`, `title` and `values`. */
export function parseCatalog(json: unknown, fallbackUid: string): CatalogInfo {
  const o = (json ?? {}) as Record<string, unknown>;
  const attributes: CatalogAttribute[] = listOf(o, 'productAttributes', 'attributes')
    .map((a) => ({
      uid: str(a?.productAttributeUid) ?? str(a?.uid) ?? '',
      title: str(a?.title) ?? str(a?.name) ?? '',
      values: listOf(a?.values)
        .map((v) => ({ uid: str(v?.productAttributeValueUid) ?? str(v?.uid) ?? '', title: str(v?.title) ?? str(v?.name) ?? '' }))
        .filter((v) => v.uid),
    }))
    .filter((a) => a.uid);
  return { catalogUid: str(o.catalogUid) ?? fallbackUid, title: str(o.title) ?? '', attributes };
}

/** Accepts `{ products: [...] }` with `productUid`, `attributes` (object or list of pairs) and optional `dimensions`. */
export function parseProducts(json: unknown): CatalogProduct[] {
  return listOf(json, 'products')
    .map((p) => {
      const attrs: Record<string, string> = {};
      const a = p?.attributes;
      if (Array.isArray(a)) {
        for (const x of a as Record<string, unknown>[]) {
          const k = str(x?.attributeUid) ?? str(x?.uid) ?? str(x?.name);
          const v = str(x?.attributeValueUid) ?? str(x?.value) ?? str(x?.valueUid);
          if (k && v) attrs[k] = v;
        }
      } else if (a && typeof a === 'object') {
        for (const [k, v] of Object.entries(a as Record<string, unknown>)) {
          const s = str(v) ?? str((v as Record<string, unknown>)?.uid) ?? str((v as Record<string, unknown>)?.value);
          if (s) attrs[k] = s;
        }
      }
      const out: CatalogProduct = { productUid: str(p?.productUid) ?? '', attributes: attrs };
      const dims = parseDimensions(p?.dimensions);
      if (dims) out.dimensions = dims;
      const statusKey = Object.keys(attrs).find((k) => /^product[-_ ]?status$/i.test(k));
      const status = (statusKey ? attrs[statusKey] : null) ?? str(p?.productStatus) ?? str(p?.status);
      if (status) out.status = status;
      return out;
    })
    .filter((p) => p.productUid);
}

/** `{ Width: { value, measureUnit } }` or `[{ name, value, measureUnit }]`. */
function parseDimensions(d: unknown): Record<string, Dimension> | null {
  const out: Record<string, Dimension> = {};
  const entries: [string, unknown][] = Array.isArray(d)
    ? (d as Record<string, unknown>[]).map((x) => [str(x?.name) ?? str(x?.type) ?? '', x])
    : d && typeof d === 'object'
      ? Object.entries(d as Record<string, unknown>)
      : [];
  for (const [k, v] of entries) {
    const value = num((v as Record<string, unknown>)?.value) ?? num(v);
    if (!k || value === null) continue;
    out[k] = { value, unit: str((v as Record<string, unknown>)?.measureUnit) ?? str((v as Record<string, unknown>)?.unit) ?? '' };
  }
  return Object.keys(out).length ? out : null;
}

/** Accepts a bare array, `{ data: [...] }` or `{ prices: [...] }`. */
export function parsePrices(json: unknown): PriceRow[] {
  return listOf(json, 'data', 'prices').flatMap((r) => {
    const price = num(r?.price);
    const quantity = num(r?.quantity);
    if (price === null || quantity === null) return [];
    return [{ quantity, price, currency: str(r?.currency) ?? '', country: str(r?.country) }];
  });
}

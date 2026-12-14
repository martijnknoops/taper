import type { CatalogProduct, CatalogProvider, CatalogSummary } from './types';

/**
 * Gelato Product API v3, read-only, header X-API-KEY (same key as the order API).
 * Docs (found 14 December 2026; the pages themselves refused automated reads from the build container, so the response
 * parsing below is deliberately tolerant):
 * - List catalogs:   GET  https://product.gelatoapis.com/v3/catalogs                 https://dashboard.gelato.com/docs/products/catalog/list/
 * - Get catalog:     GET  https://product.gelatoapis.com/v3/catalogs/{catalogUid}    https://dashboard.gelato.com/docs/products/catalog/get/
 * - Search products: POST https://product.gelatoapis.com/v3/catalogs/{catalogUid}/products:search
 *                    body { attributeFilters, limit (max 100), offset }              https://dashboard.gelato.com/docs/products/product/search/
 * No retries; a time-out simply shows an error on the page.
 */
export const GELATO_PRODUCT_API = 'https://product.gelatoapis.com/v3';
const TIMEOUT_MS = 15_000;
const PAGE = 100;
/** At most 10 calls (1000 products) per catalogue per page view. */
const MAX_PAGES = 10;

export function createGelatoCatalog(apiKey: string, fetcher: typeof fetch = fetch): CatalogProvider {
  async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ ok: true; json: unknown } | { ok: false; error: string }> {
    try {
      const res = await fetcher(`${GELATO_PRODUCT_API}${path}`, {
        method,
        headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return { ok: false, error: `Gelato antwoordde HTTP ${res.status}` };
      return { ok: true, json: await res.json() };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  return {
    mode: 'live',
    async listCatalogs() {
      const r = await call('GET', '/catalogs');
      if (!r.ok) return { ok: false, data: [], error: r.error };
      return { ok: true, data: parseCatalogs(r.json), error: null };
    },
    async listProducts(catalogUid) {
      const products: CatalogProduct[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const r = await call('POST', `/catalogs/${encodeURIComponent(catalogUid)}/products:search`, { attributeFilters: {}, limit: PAGE, offset: page * PAGE });
        if (!r.ok) return { ok: false, data: products, error: r.error, truncated: false };
        const batch = parseProducts(r.json);
        products.push(...batch);
        if (batch.length < PAGE) return { ok: true, data: products, error: null, truncated: false };
      }
      return { ok: true, data: products, error: null, truncated: true };
    },
  };
}

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null);

/** Accepts `{ data: [...] }`, `{ catalogs: [...] }` or a bare array. */
export function parseCatalogs(json: unknown): CatalogSummary[] {
  const o = json as Record<string, unknown> | unknown[] | null;
  const list = Array.isArray(o) ? o : Array.isArray(o?.data) ? o.data : Array.isArray(o?.catalogs) ? o.catalogs : [];
  return (list as Record<string, unknown>[])
    .map((c) => ({ catalogUid: str(c?.catalogUid) ?? str(c?.uid) ?? '', title: str(c?.title) ?? str(c?.name) ?? '' }))
    .filter((c) => c.catalogUid);
}

/** Accepts `{ products: [...] }` with `productUid` and `attributes` as an object or as a list of { uid/value } pairs. */
export function parseProducts(json: unknown): CatalogProduct[] {
  const o = json as Record<string, unknown> | null;
  const list = Array.isArray(o?.products) ? (o.products as Record<string, unknown>[]) : [];
  return list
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
      return { productUid: str(p?.productUid) ?? '', attributes: attrs };
    })
    .filter((p) => p.productUid);
}

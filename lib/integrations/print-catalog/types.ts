/** Gelato product catalogue, read-only (phase 12, beheer → "Drukker: productcodes"). Never creates orders. */
export interface CatalogSummary {
  catalogUid: string;
  title: string;
}

export interface CatalogProduct {
  productUid: string;
  /** Attribute UID → value UID, e.g. { Orientation: 'ver', PaperFormat: '300x400-mm' }. */
  attributes: Record<string, string>;
}

export interface CatalogResult<T> {
  ok: boolean;
  data: T;
  /** Never contains the API key. */
  error: string | null;
}

export interface CatalogProvider {
  readonly mode: 'mock' | 'live';
  listCatalogs(): Promise<CatalogResult<CatalogSummary[]>>;
  /** All products of one catalogue (paged internally, capped so a page view never makes more than a few calls). */
  listProducts(catalogUid: string): Promise<CatalogResult<CatalogProduct[]> & { truncated: boolean }>;
}

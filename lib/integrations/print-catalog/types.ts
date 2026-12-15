/** Gelato product catalogue, read-only (phase 12, beheer → "Drukker: productcodes"). Never creates orders. */
export interface CatalogSummary {
  catalogUid: string;
  title: string;
}

/** One attribute of a catalogue as Gelato describes it (GET /v3/catalogs/{catalogUid} → productAttributes). */
export interface CatalogAttribute {
  /** productAttributeUid: the key used in product.attributes and in attributeFilters. */
  uid: string;
  title: string;
  values: { uid: string; title: string }[];
}

export interface CatalogInfo extends CatalogSummary {
  attributes: CatalogAttribute[];
}

export interface Dimension {
  value: number;
  unit: string;
}

export interface CatalogProduct {
  productUid: string;
  /** Attribute UID → value UID, e.g. { Orientation: 'ver', PaperFormat: '300x400-mm' }. */
  attributes: Record<string, string>;
  /** Dimension name (as Gelato sends it, e.g. Width, Height) → value + unit. Absent when Gelato sends none. */
  dimensions?: Record<string, Dimension>;
  /** Product status (e.g. activated, deactivated, deprecated): attribute ProductStatus or a top-level field. */
  status?: string;
}

export interface PriceRow {
  quantity: number;
  /** In the currency below, as Gelato sends it (a decimal amount, not cents). */
  price: number;
  currency: string;
  country: string | null;
}

/** What was sent and what Gelato answered, for display on the admin page. Never headers or the API key. */
export interface RequestFailure {
  status: number | null;
  /** Response body, cut to 500 characters, with the key masked should it ever be echoed. */
  responseBody: string;
  request: { method: 'GET' | 'POST'; url: string; body: unknown };
}

export interface CatalogResult<T> {
  ok: boolean;
  data: T;
  /** Never contains the API key. */
  error: string | null;
  failure?: RequestFailure | null;
}

/** attributeUid → allowed value UIDs, the shape of Gelato's attributeFilters. */
export type AttributeFilters = Record<string, string[]>;

export interface SearchResult extends CatalogResult<CatalogProduct[]> {
  /** Number of search calls made. */
  pages: number;
  /** True only if the safety cap on pages was hit before the last page. */
  truncated: boolean;
}

export interface CatalogProvider {
  readonly mode: 'mock' | 'live';
  listCatalogs(): Promise<CatalogResult<CatalogSummary[]>>;
  /** Catalogue details with its attributes and their titles (read from the API, never hard-coded). */
  getCatalog(catalogUid: string): Promise<CatalogResult<CatalogInfo | null>>;
  /** All products of one catalogue matching the filters, paging until the last page. */
  searchProducts(catalogUid: string, filters: AttributeFilters): Promise<SearchResult>;
  /** One product, including its dimensions. */
  getProduct(productUid: string): Promise<CatalogResult<CatalogProduct | null>>;
  /** Product prices for one country/currency; a price lookup, never an order. */
  getPrices(productUid: string, country: string, currency: string): Promise<CatalogResult<PriceRow[]>>;
}

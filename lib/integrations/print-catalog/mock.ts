import type { CatalogInfo, CatalogProduct, CatalogProvider } from './types';

/**
 * Example data for the catalogue page without a Gelato key. INVENTED on purpose and marked as such: every product UID
 * and value UID starts with "voorbeeld" so it can never be mistaken for a real Gelato code. The shape follows the
 * Gelato docs (attribute UID → value UID, with titles in the catalogue). Ready-to-hang frames are in the catalogue
 * "mounted-framed-posters", as at Gelato. Deliberate traps (a 30x40-inch size, 170 gsm paper, "Dark wood", frames
 * outside the Ready-to-hang catalogue, aluminium, Deactivated) show the page's checks working.
 * Product details and prices are not simulated: the check section shows "not available in mock mode".
 */
const SIZES = [
  { uid: 'voorbeeld-300x400-mm', title: '300x400 mm (voorbeeld)' },
  { uid: 'voorbeeld-500x700-mm', title: '500x700 mm (voorbeeld)' },
  { uid: 'voorbeeld-30x40-inch', title: '30x40 inch (voorbeeld)' },
  { uid: 'voorbeeld-210x297-mm', title: 'A4 (voorbeeld)' },
];
const PAPERS = [
  { uid: 'voorbeeld-200-gsm-uncoated', title: 'Premium mat 200 gsm (voorbeeld)' },
  { uid: 'voorbeeld-200-gsm-coated-silk', title: 'Premium zijdeglans 200 gsm (voorbeeld)' },
  { uid: 'voorbeeld-170-gsm-coated-silk', title: 'Classic zijdeglans 170 gsm (voorbeeld)' },
];
const ORIENTATIONS = [
  { uid: 'ver', title: 'Portrait' },
  { uid: 'hor', title: 'Landscape' },
];
const COLOURS = [
  { uid: 'voorbeeld-black', title: 'Black' },
  { uid: 'voorbeeld-white', title: 'White' },
  { uid: 'voorbeeld-natural-wood', title: 'Natural wood' },
  { uid: 'voorbeeld-dark-wood', title: 'Dark wood' },
];
const MATERIALS = [
  { uid: 'voorbeeld-wood', title: 'Wood' },
  { uid: 'voorbeeld-aluminium', title: 'Aluminium' },
];
const STATUSES = [
  { uid: 'activated', title: 'Activated' },
  { uid: 'deactivated', title: 'Deactivated' },
];

const CATALOGS: Record<string, CatalogInfo> = {
  posters: {
    catalogUid: 'posters',
    title: 'Posters (voorbeeld)',
    attributes: [
      { uid: 'VoorbeeldFormaat', title: 'Formaat', values: SIZES },
      { uid: 'VoorbeeldPapier', title: 'Papier', values: PAPERS },
      { uid: 'VoorbeeldOrientation', title: 'Orientation', values: ORIENTATIONS },
    ],
  },
  'framed-posters': {
    catalogUid: 'framed-posters',
    title: 'Ingelijste posters (voorbeeld)',
    attributes: [
      { uid: 'VoorbeeldFormaat', title: 'Formaat', values: SIZES },
      { uid: 'VoorbeeldPapier', title: 'Papier', values: PAPERS },
      { uid: 'VoorbeeldFrameColor', title: 'Frame color', values: COLOURS },
      { uid: 'VoorbeeldOrientation', title: 'Orientation', values: ORIENTATIONS },
    ],
  },
  'mounted-framed-posters': {
    catalogUid: 'mounted-framed-posters',
    title: 'Ready-to-hang ingelijste posters (voorbeeld)',
    attributes: [
      { uid: 'VoorbeeldFormaat', title: 'Formaat', values: SIZES },
      { uid: 'VoorbeeldPapier', title: 'Papier', values: PAPERS },
      { uid: 'VoorbeeldFrameColor', title: 'Frame color', values: COLOURS },
      { uid: 'VoorbeeldFrameMaterial', title: 'Frame material', values: MATERIALS },
      { uid: 'VoorbeeldProductStatus', title: 'Product status', values: STATUSES },
      { uid: 'VoorbeeldOrientation', title: 'Orientation', values: ORIENTATIONS },
    ],
  },
  canvas: { catalogUid: 'canvas', title: 'Canvas (voorbeeld)', attributes: [] },
};
/** Same as "posters", but every search with filters answers HTTP 400: shows the fallback in mock mode. */
CATALOGS['voorbeeld-filterfout'] = { ...CATALOGS.posters!, catalogUid: 'voorbeeld-filterfout', title: 'Filterfout (voorbeeld)' };

const short = (uid: string) => uid.replace(/^voorbeeld-/, '');

function products(catalogUid: string): CatalogProduct[] {
  if (catalogUid === 'posters' || catalogUid === 'voorbeeld-filterfout')
    return SIZES.flatMap((s) =>
      PAPERS.flatMap((p) =>
        ORIENTATIONS.map((o) => ({
          productUid: `voorbeeld_poster_${short(s.uid)}_${short(p.uid)}_${o.uid}`,
          attributes: { VoorbeeldFormaat: s.uid, VoorbeeldPapier: p.uid, VoorbeeldOrientation: o.uid },
        })),
      ),
    );
  if (catalogUid === 'framed-posters')
    return SIZES.flatMap((s) =>
      PAPERS.flatMap((p) =>
        COLOURS.flatMap((c) =>
          ORIENTATIONS.map((o) => ({
            productUid: `voorbeeld_frame_${short(s.uid)}_${short(p.uid)}_${short(c.uid)}_${o.uid}`,
            attributes: { VoorbeeldFormaat: s.uid, VoorbeeldPapier: p.uid, VoorbeeldFrameColor: c.uid, VoorbeeldOrientation: o.uid },
          })),
        ),
      ),
    );
  if (catalogUid === 'mounted-framed-posters')
    return SIZES.flatMap((s) =>
      PAPERS.flatMap((p) =>
        COLOURS.flatMap((c) =>
          MATERIALS.flatMap((m) =>
            STATUSES.flatMap((st) =>
              ORIENTATIONS.map((o) => ({
                productUid: `voorbeeld_mounted_${short(s.uid)}_${short(p.uid)}_${short(c.uid)}_${short(m.uid)}_${st.uid}_${o.uid}`,
                attributes: {
                  VoorbeeldFormaat: s.uid,
                  VoorbeeldPapier: p.uid,
                  VoorbeeldFrameColor: c.uid,
                  VoorbeeldFrameMaterial: m.uid,
                  VoorbeeldProductStatus: st.uid,
                  VoorbeeldOrientation: o.uid,
                },
              })),
            ),
          ),
        ),
      ),
    );
  return [];
}

const NOT_IN_MOCK = 'Nepmodus: geen gegevens van Gelato (er is geen sleutel of PRINT_MODE=mock).';

export const mockCatalogProvider: CatalogProvider = {
  mode: 'mock',
  async listCatalogs() {
    return { ok: true, data: Object.values(CATALOGS).map(({ catalogUid, title }) => ({ catalogUid, title })), error: null };
  },
  async getCatalog(catalogUid) {
    return { ok: true, data: CATALOGS[catalogUid] ?? null, error: null };
  },
  async searchProducts(catalogUid, filters) {
    if (catalogUid === 'voorbeeld-filterfout' && Object.keys(filters).length) {
      const responseBody = '{"message":"voorbeeld: attributeFilters niet aanvaard"}';
      return {
        ok: false,
        data: [],
        error: 'Gelato antwoordde HTTP 400',
        failure: { status: 400, responseBody, request: { method: 'POST', url: `voorbeeld://catalogs/${catalogUid}/products:search`, body: { attributeFilters: filters, limit: 100, offset: 0 } } },
        pages: 1,
        truncated: false,
      };
    }
    const data = products(catalogUid).filter((p) => Object.entries(filters).every(([k, vs]) => vs.includes(p.attributes[k] ?? '')));
    return { ok: true, data, error: null, pages: 1, truncated: false };
  },
  async getProduct() {
    return { ok: false, data: null, error: NOT_IN_MOCK };
  },
  async getPrices() {
    return { ok: false, data: [], error: NOT_IN_MOCK };
  },
};

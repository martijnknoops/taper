import type { CatalogProduct, CatalogProvider } from './types';

/**
 * Example data for the catalogue page without a Gelato key. INVENTED on purpose and marked as such: every product UID
 * starts with "voorbeeld_" so it can never be mistaken for a real Gelato code (CLAUDE.md: no invented product IDs in
 * lib/integrations/print/products.ts). The shape follows the Gelato docs (attribute UID → value UID).
 */
const SIZES = [
  { fmt: '300x400-mm', tag: '30x40' },
  { fmt: '500x700-mm', tag: '50x70' },
  { fmt: '210x297-mm', tag: 'a4' },
];
const PAPERS = ['mat', 'zijdeglans'];
const ORIENTATIONS = ['ver', 'hor'];
const FRAMES = ['black', 'white', 'natural-wood'];

function posters(): CatalogProduct[] {
  return SIZES.flatMap((s) =>
    PAPERS.flatMap((p) =>
      ORIENTATIONS.map((o) => ({
        productUid: `voorbeeld_poster_${s.tag}_${p}_${o}`,
        attributes: { PaperFormat: s.fmt, PaperType: `voorbeeld-${p}`, Orientation: o },
      })),
    ),
  );
}

function framed(): CatalogProduct[] {
  return SIZES.flatMap((s) =>
    FRAMES.flatMap((f) =>
      PAPERS.flatMap((p) =>
        ORIENTATIONS.map((o) => ({
          productUid: `voorbeeld_frame_${s.tag}_${f}_${p}_${o}`,
          attributes: { PaperFormat: s.fmt, PaperType: `voorbeeld-${p}`, FrameColor: f, Orientation: o },
        })),
      ),
    ),
  );
}

export const mockCatalogProvider: CatalogProvider = {
  mode: 'mock',
  async listCatalogs() {
    return {
      ok: true,
      data: [
        { catalogUid: 'posters', title: 'Posters (voorbeeld)' },
        { catalogUid: 'framed-posters', title: 'Ingelijste posters (voorbeeld)' },
        { catalogUid: 'canvas', title: 'Canvas (voorbeeld)' },
      ],
      error: null,
    };
  },
  async listProducts(catalogUid) {
    const data = catalogUid === 'posters' ? posters() : catalogUid === 'framed-posters' ? framed() : [];
    return { ok: true, data, error: null, truncated: false };
  },
};

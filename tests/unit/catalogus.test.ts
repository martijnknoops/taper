import { describe, expect, it, vi } from 'vitest';
import {
  PRODUCT_KEYS,
  candidatesFor,
  applyFilters,
  checkCode,
  codeCheckFailed,
  filledCodes,
  inspectCode,
  narrowingFilters,
  parseKey,
  READY_TO_HANG_CATALOG,
  searchCatalog,
  type CatalogInfo,
  type CatalogProvider,
  type ProductWithCatalog,
} from '@/lib/integrations/print-catalog';
import { mockCatalogProvider } from '@/lib/integrations/print-catalog/mock';
import { GELATO_PRODUCT_API, SEARCH_PAGE, createGelatoCatalog, parseCatalog, parseCatalogs, parsePrices, parseProducts } from '@/lib/integrations/print-catalog/live';
import { GELATO_PRODUCT_UIDS, GELATO_REFERENCE_COST_BE_CENTS, referenceCostCents } from '@/lib/integrations/print/products';

/** Phase 12: Gelato catalogue lookup in /beheer (read-only). */
async function mockData() {
  const all: ProductWithCatalog[] = [];
  const infos: Record<string, CatalogInfo | null> = {};
  for (const c of ['posters', 'framed-posters', 'mounted-framed-posters']) {
    const s = await searchCatalog(mockCatalogProvider, c);
    infos[c] = s.catalog;
    all.push(...s.products.map((p) => ({ ...p, catalogUid: c })));
  }
  return { all, infos };
}

describe('kandidaten per Taper-sleutel', () => {
  it('alle 32 sleutels (24 met lijst) krijgen precies één exacte kandidaat in de voorbeelddata', async () => {
    const { all, infos } = await mockData();
    expect(PRODUCT_KEYS).toHaveLength(32);
    expect(PRODUCT_KEYS.filter((k) => !k.includes('geen-lijst'))).toHaveLength(24);
    for (const key of PRODUCT_KEYS) {
      const { exact } = candidatesFor(key, all, infos);
      expect(exact, key).toHaveLength(1);
      const uid = exact[0]!.productUid;
      expect(uid, key).toContain(key.startsWith('30x40') ? '300x400-mm' : '500x700-mm');
      expect(uid, key).toContain(key.includes('zijdeglans') ? '200-gsm-coated-silk' : '200-gsm-uncoated');
      expect(exact[0]!.gsm, key).toBe(200);
      expect(uid.endsWith(key.endsWith('liggend') ? '_hor' : '_ver'), key).toBe(true);
      if (key.includes('geen-lijst')) expect(uid, key).toContain('voorbeeld_poster_');
      else {
        // Ready-to-hang = the catalogue mounted-framed-posters, wooden, activated.
        expect(exact[0]!.catalogUid, key).toBe(READY_TO_HANG_CATALOG);
        expect(uid, key).toContain('_wood_activated_');
        expect(uid, key).toContain(key.includes('-zwart') ? '_black_' : key.includes('-wit') ? '_white_' : '_natural-wood_');
      }
    }
  });

  it('nooit exact: 30x40-inch, A4, 170 gsm, Dark wood, buiten mounted-framed-posters, aluminium, Deactivated', async () => {
    const { all, infos } = await mockData();
    for (const key of PRODUCT_KEYS) {
      for (const c of candidatesFor(key, all, infos, 100).exact) {
        expect(c.productUid).not.toMatch(/30x40-inch|210x297|170-gsm|dark-wood|aluminium|deactivated|voorbeeld_frame_/);
      }
    }
  });

  it('aluminium en Deactivated/Deprecated worden zelfs als "dichtstbij" nooit getoond', async () => {
    const { all, infos } = await mockData();
    const onlyBad = all.filter((p) => /aluminium|deactivated/.test(p.productUid));
    expect(onlyBad.length).toBeGreaterThan(0);
    const deprecated = { productUid: 'x_frc_black_ver', catalogUid: READY_TO_HANG_CATALOG, attributes: { ProductStatus: 'deprecated' } };
    const r = candidatesFor('30x40-mat-zwart', [...onlyBad, deprecated], infos);
    expect(r.exact).toEqual([]);
    expect(r.near).toEqual([]);
  });

  it('een lijst buiten mounted-framed-posters mist "Ready-to-hang"', async () => {
    const { all, infos } = await mockData();
    const r = candidatesFor('50x70-mat-eik', all.filter((p) => p.catalogUid !== READY_TO_HANG_CATALOG), infos);
    expect(r.exact).toHaveLength(0);
    expect(r.near[0]!.missing).toEqual(['ophanging']);
    expect(r.near[0]!.productUid).toContain('_natural-wood_');
  });

  it('zonder exacte match: de dichtstbijzijnde, met wat ontbreekt', async () => {
    const { all, infos } = await mockData();
    const r = candidatesFor('50x70-mat-eik', all.filter((p) => !p.productUid.includes('_natural-wood_')), infos);
    expect(r.exact).toHaveLength(0);
    expect(r.near[0]!.missing).toEqual(['kleur']);
  });

  it('kleur eik herkent ook natural-wood in de code zelf (frc_natural-wood)', () => {
    const p = { productUid: 'frame_and_poster_mounted_product_frs_300x400-mm_frc_natural-wood_frm_wood_pf_300x400-mm_pt_200-gsm-uncoated_ver', catalogUid: READY_TO_HANG_CATALOG, attributes: {} };
    expect(candidatesFor('30x40-mat-eik', [p]).exact).toHaveLength(1);
    expect(candidatesFor('30x40-mat-zwart', [p]).exact).toHaveLength(0);
  });

  it('de filters komen uit de catalogusattributen: twee formaten in mm en 200 gsm, nooit inch', async () => {
    const info = (await mockCatalogProvider.getCatalog('mounted-framed-posters')).data;
    expect(narrowingFilters(info)).toEqual({
      VoorbeeldFormaat: ['voorbeeld-300x400-mm', 'voorbeeld-500x700-mm'],
      VoorbeeldPapier: ['voorbeeld-200-gsm-uncoated', 'voorbeeld-200-gsm-coated-silk'],
    });
    expect(narrowingFilters(null)).toEqual({});
  });

  it('voorbeeldgegevens herkenbaar verzonnen; alle 32 codes ingevuld volgens het patroon', async () => {
    const { all } = await mockData();
    for (const p of all) expect(p.productUid.startsWith('voorbeeld_')).toBe(true);
    const filled = filledCodes();
    expect(filled).toHaveLength(32);
    const S = { '30x40': '300x400-mm', '50x70': '500x700-mm' } as const;
    const C = { zwart: 'black', wit: 'white', eik: 'natural-wood' } as const;
    const P = { mat: '200-gsm-uncoated', zijdeglans: '200-gsm-coated-silk' } as const;
    for (const f of filled) {
      const k = parseKey(f.key);
      const o = k.liggend ? 'hor' : 'ver';
      if (!k.frame) {
        expect(f.productUid).toMatch(/^flat_(300x400-mm-12x16-inch|500x700-mm-20x28-inch)_200-gsm-80lb-(uncoated|coated-silk)_4-0_(ver|hor)$/);
        expect(f.productUid.endsWith(`_${o}`)).toBe(true);
        expect(f.productUid.includes('coated-silk')).toBe(k.paper === 'zijdeglans');
        expect(f.productUid.includes(S[k.format])).toBe(true);
      } else {
        expect(f.productUid, f.key).toBe(
          `frame_and_poster_mounted_product_frs_${S[k.format]}_frc_${C[k.frame]}_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_${S[k.format]}_pt_${P[k.paper]}_cl_4-0_ct_none_prt_none_${o}`,
        );
      }
    }
    // The two codes Martijn confirmed on the preview.
    expect(GELATO_PRODUCT_UIDS['30x40-mat-zwart']).toBe(
      'frame_and_poster_mounted_product_frs_300x400-mm_frc_black_frm_wood_frp_w12xt22-mm_gt_plexiglass__pf_300x400-mm_pt_200-gsm-uncoated_cl_4-0_ct_none_prt_none_ver',
    );
  });

  it('referentieprijzen: alle 32 sleutels, liggend = staand', () => {
    for (const key of PRODUCT_KEYS) expect(referenceCostCents(key), key).toBe(referenceCostCents(key.replace(/-liggend$/, '') as typeof key));
    expect(referenceCostCents('30x40-mat-zwart')).toBe(3161);
    expect(referenceCostCents('30x40-mat-wit-liggend')).toBe(3161);
    expect(referenceCostCents('30x40-mat-eik')).toBe(3326);
    expect(referenceCostCents('50x70-mat-zwart')).toBe(5917);
    expect(referenceCostCents('50x70-mat-eik')).toBe(6315);
    expect(referenceCostCents('30x40-zijdeglans-wit')).toBe(3102);
    expect(referenceCostCents('30x40-zijdeglans-eik')).toBe(3267);
    expect(referenceCostCents('50x70-zijdeglans-zwart-liggend')).toBe(5845);
    expect(referenceCostCents('50x70-zijdeglans-eik')).toBe(6244);
    expect(referenceCostCents('30x40-mat-geen-lijst')).toBe(1231);
  });
});

describe('code handmatig controleren (alleen lezen)', () => {
  it('toont afmetingen, papier, lijstkleur, assemblage, gsm en de BE-prijs', async () => {
    const calls: string[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${String(url)}`);
      if (String(url).includes('/prices')) return Response.json([{ country: 'BE', quantity: 1, price: 40.1, currency: 'EUR' }]);
      return Response.json({
        productUid: 'framed_poster_x',
        attributes: { PaperType: '200-gsm-80lb-uncoated', FrameColor: 'black', FrameAssembling: 'ready-to-hang', Orientation: 'ver' },
        dimensions: { Width: { value: 300, measureUnit: 'mm' }, Height: { value: 400, measureUnit: 'mm' } },
      });
    }) as unknown as typeof fetch;
    const i = await inspectCode(createGelatoCatalog('k', fetcher), '  framed_poster_x ');
    expect(i.productUid).toBe('framed_poster_x');
    expect(i.sizeMm).toEqual({ width: 300, height: 400 });
    expect(i.gsm).toBe(200);
    expect(i.priceCents).toBe(4010);
    expect(i.highlights.map((h) => [h.label, h.value])).toEqual([
      ['papier', '200-gsm-80lb-uncoated'],
      ['lijstkleur', 'black'],
      ['assemblage', 'ready-to-hang'],
      ['richting', 'ver'],
    ]);
    expect(calls.every((c) => c.startsWith('GET '))).toBe(true);
  });

  it('weigert iets wat geen product-UID is, zonder Gelato te bellen', async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    const i = await inspectCode(createGelatoCatalog('k', fetcher), 'flat_a b/../x');
    expect(i.invalid).toMatch(/geen product-UID/);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('een 404 toont het antwoord van Gelato', async () => {
    const fetcher = vi.fn(async () => new Response('{"message":"Product not found"}', { status: 404 })) as unknown as typeof fetch;
    const i = await inspectCode(createGelatoCatalog('k', fetcher), 'bestaat_niet');
    expect(i.productError).toBe('Gelato antwoordde HTTP 404');
    expect(i.productFailure).toMatchObject({ status: 404, responseBody: '{"message":"Product not found"}', request: { method: 'GET', body: null } });
  });
});

describe('controle van ingevulde codes (alleen lezen)', () => {
  function fakeProvider(dims: Record<string, unknown> | null, prices: unknown, status: string | null = 'activated'): CatalogProvider {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('/prices')) return Response.json(prices);
      const attributes: Record<string, string> = { PaperFormat: '300x400-mm-12x16-inch' };
      if (status) attributes.ProductStatus = status;
      return Response.json({ productUid: 'x', attributes, ...(dims ? { dimensions: dims } : {}) });
    }) as unknown as typeof fetch;
    return createGelatoCatalog('sleutel-test', fetcher);
  }

  it('exact 300×400 mm en dezelfde prijs: alles in orde', async () => {
    const p = fakeProvider({ Width: { value: 300, measureUnit: 'mm' }, Height: { value: 400, measureUnit: 'mm' } }, [
      { productUid: 'x', country: 'BE', quantity: 1, price: 12.31, currency: 'EUR' },
      { productUid: 'x', country: 'BE', quantity: 2, price: 11.5, currency: 'EUR' },
    ]);
    const c = await checkCode(p, '30x40-mat-geen-lijst', 'flat_300x400-mm-12x16-inch_200-gsm-80lb-uncoated_4-0_ver');
    expect(c).toMatchObject({
      exists: true,
      status: 'activated',
      isActivated: true,
      sizeMm: { width: 300, height: 400 },
      sizeOk: true,
      orientationOk: true,
      inchWarning: false,
      gelatoCents: 1231,
      referenceCents: 1231,
      priceDeltaCents: 0,
    });
    expect(codeCheckFailed(c)).toBe(false);
  });

  it('lijstcode: buitenmaat groter dan de poster is geen fout; referentie Ready-to-hang; eik 33,26', async () => {
    const uid = GELATO_PRODUCT_UIDS['30x40-mat-eik'];
    const p = fakeProvider({ Width: { value: 324, measureUnit: 'mm' }, Height: { value: 424, measureUnit: 'mm' } }, [{ country: 'BE', quantity: 1, price: 33.26, currency: 'EUR' }]);
    const c = await checkCode(p, '30x40-mat-eik', uid);
    expect(c).toMatchObject({ exists: true, isActivated: true, sizeOk: null, sizeInCodeOk: true, referenceCents: 3326, gelatoCents: 3326, priceDeltaCents: 0 });
    expect(c.sizeNote).toMatch(/Buitenmaat/);
    expect(codeCheckFailed(c)).toBe(false);
    const wrong = await checkCode(p, '50x70-mat-eik', uid); // 30x40 code under a 50x70 key
    expect(wrong.sizeInCodeOk).toBe(false);
    expect(codeCheckFailed(wrong)).toBe(true);
  });

  it('niet activated of zonder status: rood', async () => {
    const dims = { Width: { value: 300, measureUnit: 'mm' }, Height: { value: 400, measureUnit: 'mm' } };
    for (const status of ['deactivated', 'Deprecated', null]) {
      const c = await checkCode(fakeProvider(dims, [], status), '30x40-mat-geen-lijst', 'x');
      expect(c.exists).toBe(true);
      expect(c.isActivated).toBe(false);
      expect(codeCheckFailed(c), String(status)).toBe(true);
    }
  });

  it('een code die niet bestaat (404): rood, met het antwoord van Gelato', async () => {
    const fetcher = vi.fn(async () => new Response('{"message":"Product not found"}', { status: 404 })) as unknown as typeof fetch;
    const c = await checkCode(createGelatoCatalog('k', fetcher), '50x70-zijdeglans-wit-liggend', 'bestaat_niet');
    expect(c.exists).toBe(false);
    expect(c.existsNote).toBe('Bestaat niet bij Gelato (HTTP 404).');
    expect(codeCheckFailed(c)).toBe(true);
  });

  it('meldt een afwijkende maat, verkeerde richting en een prijsverschil', async () => {
    const p = fakeProvider({ Width: { value: 30.5, measureUnit: 'cm' }, Height: { value: 40.6, measureUnit: 'cm' } }, [{ country: 'BE', quantity: 1, price: 16.5, currency: 'EUR' }]);
    const c = await checkCode(p, '50x70-zijdeglans-geen-lijst-liggend', 'iets');
    expect(c.sizeMm).toEqual({ width: 305, height: 406 });
    expect(c.sizeOk).toBe(false);
    expect(c.orientationOk).toBe(false);
    expect(c.referenceCents).toBe(GELATO_REFERENCE_COST_BE_CENTS['50x70-zijdeglans-geen-lijst']);
    expect(c.priceDeltaCents).toBe(1650 - 1527);
  });

  it('waarschuwt bij "30x40-inch" en zegt eerlijk wanneer Gelato geen maat of prijs geeft', async () => {
    const c = await checkCode(fakeProvider(null, []), '30x40-mat-geen-lijst', 'flat_30x40-inch_76x102-cm');
    expect(c.inchWarning).toBe(true);
    expect(c.sizeMm).toBeNull();
    expect(c.sizeNote).toMatch(/geen breedte\/hoogte/);
    expect(c.gelatoCents).toBeNull();
    expect(c.priceNote).toMatch(/geen prijs/);
  });

  it('in nepmodus: geen verzonnen maten of prijzen', async () => {
    const c = await checkCode(mockCatalogProvider, '30x40-mat-geen-lijst', 'x');
    expect(c.sizeMm).toBeNull();
    expect(c.gelatoCents).toBeNull();
    expect(c.exists).toBeNull();
    expect(c.existsNote).toMatch(/Nepmodus/);
    expect(codeCheckFailed(c)).toBe(false);
  });
});

describe('Gelato-catalogus (live client, met een nep-fetch)', () => {
  it('leest attributen, zoekt met filters en bladert tot de laatste pagina (geen grens van 1000)', async () => {
    const calls: { url: string; method: string; key: string | null; body: Record<string, unknown> | null }[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url: String(url), method: init?.method ?? 'GET', key: h.get('X-API-KEY'), body });
      if (String(url).endsWith('/catalogs/posters'))
        return Response.json({
          catalogUid: 'posters',
          title: 'Posters',
          productAttributes: [
            { productAttributeUid: 'PaperFormat', title: 'Paper format', values: [{ productAttributeValueUid: '300x400-mm-12x16-inch', title: '30x40 cm' }, { productAttributeValueUid: '30x40-inch-760x1000-mm', title: '30x40 inch' }] },
            { productAttributeUid: 'PaperType', title: 'Paper type', values: [{ productAttributeValueUid: '200-gsm-80lb-uncoated', title: 'Premium matte' }] },
          ],
        });
      const offset = body!.offset as number;
      const n = offset < 11 * SEARCH_PAGE ? SEARCH_PAGE : 7; // 12 pages: 1107 products, past the old cap of 1000
      return Response.json({ products: Array.from({ length: n }, (_, i) => ({ productUid: `p_${offset + i}`, attributes: { Orientation: 'ver' } })) });
    }) as unknown as typeof fetch;
    const s = await searchCatalog(createGelatoCatalog('sleutel-test', fetcher), 'posters');
    expect(s.products).toHaveLength(1107);
    expect(s.pages).toBe(12);
    expect(s.truncated).toBe(false);
    expect(s.filters).toEqual({ PaperFormat: ['300x400-mm-12x16-inch'], PaperType: ['200-gsm-80lb-uncoated'] });
    expect(calls[1]).toMatchObject({ method: 'POST', body: { attributeFilters: s.filters, limit: SEARCH_PAGE, offset: 0 } });
    expect(calls.every((x) => x.url.startsWith(GELATO_PRODUCT_API) && x.key === 'sleutel-test')).toBe(true);
    expect(calls.some((x) => /order/i.test(x.url))).toBe(false);
  });

  it('vindt de gefilterde zoekopdracht niets, dan alle pagina’s zonder filter', async () => {
    const bodies: unknown[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (!init?.body) return Response.json({ productAttributes: [{ productAttributeUid: 'Size', values: [{ productAttributeValueUid: '500x700-mm' }] }] });
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      return Response.json({ products: Object.keys(body.attributeFilters).length ? [] : [{ productUid: 'a', attributes: {} }] });
    }) as unknown as typeof fetch;
    const s = await searchCatalog(createGelatoCatalog('k', fetcher), 'c');
    expect(s.method).toBe('zonder-filter-geen-resultaat');
    expect(s.products).toHaveLength(1);
    expect(bodies).toEqual([
      { attributeFilters: { Size: ['500x700-mm'] }, limit: SEARCH_PAGE, offset: 0 },
      { attributeFilters: {}, limit: SEARCH_PAGE, offset: 0 },
    ]);
  });

  it('een 400 op de zoekopdracht met filters: alles zonder filter, pagina per pagina, daarna in de code gefilterd', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (!init?.body)
        return Response.json({
          productAttributes: [
            { productAttributeUid: 'PaperFormat', values: [{ productAttributeValueUid: '300x400-mm-12x16-inch' }, { productAttributeValueUid: '210x297-mm-a4' }] },
          ],
        });
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      if (Object.keys(body.attributeFilters).length)
        return new Response(JSON.stringify({ code: 'invalid_argument', message: 'x'.repeat(800), echo: 'sleutel-geheim' }), { status: 400 });
      const offset = body.offset as number;
      const n = offset < 2 * SEARCH_PAGE ? SEARCH_PAGE : 3; // 3 pages, 203 products
      return Response.json({
        products: Array.from({ length: n }, (_, i) => ({ productUid: `p_${offset + i}`, attributes: { PaperFormat: (offset + i) % 2 ? '210x297-mm-a4' : '300x400-mm-12x16-inch' } })),
      });
    }) as unknown as typeof fetch;
    const s = await searchCatalog(createGelatoCatalog('sleutel-geheim', fetcher), 'posters');
    expect(s.method).toBe('zonder-filter-na-fout');
    expect(s.read).toBe(203);
    expect(s.products).toHaveLength(102);
    expect(s.products.every((p) => p.attributes.PaperFormat === '300x400-mm-12x16-inch')).toBe(true);
    expect(s.error).toBeNull();
    expect(s.pages).toBe(4);
    expect(bodies.map((b) => [Object.keys(b.attributeFilters as object).length, b.limit, b.offset])).toEqual([
      [1, SEARCH_PAGE, 0],
      [0, SEARCH_PAGE, 0],
      [0, SEARCH_PAGE, SEARCH_PAGE],
      [0, SEARCH_PAGE, 2 * SEARCH_PAGE],
    ]);
    // What was sent and what Gelato said, without headers or the key.
    const f = s.filterFailure!;
    expect(f.status).toBe(400);
    expect(f.request).toEqual({
      method: 'POST',
      url: `${GELATO_PRODUCT_API}/catalogs/posters/products:search`,
      body: { attributeFilters: { PaperFormat: ['300x400-mm-12x16-inch'] }, limit: SEARCH_PAGE, offset: 0 },
    });
    expect(f.responseBody).toHaveLength(500);
    expect(f.responseBody).toContain('invalid_argument');
    expect(JSON.stringify(s)).not.toContain('sleutel-geheim');
    expect(JSON.stringify(s)).not.toMatch(/X-API-KEY/i);
  });

  it('een 400 zonder filters: de fout met verzonden aanvraag en antwoord, geen tweede poging', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
      init?.body ? new Response('{"message":"limit too high"}', { status: 400 }) : Response.json({ productAttributes: [] }),
    ) as unknown as typeof fetch;
    const s = await searchCatalog(createGelatoCatalog('k', fetcher), 'canvas');
    expect(s.method).toBe('zonder-filter');
    expect(s.error).toBe('Gelato antwoordde HTTP 400');
    expect(s.failure).toMatchObject({ status: 400, responseBody: '{"message":"limit too high"}', request: { method: 'POST' } });
    expect(fetcher).toHaveBeenCalledTimes(2); // catalogue + one search
  });

  it('een 5xx of time-out op de filter valt niet terug (geen extra aanvragen bij een storing)', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
      init?.body ? new Response('kapot', { status: 503 }) : Response.json({ productAttributes: [{ productAttributeUid: 'S', values: [{ productAttributeValueUid: '500x700-mm' }] }] }),
    ) as unknown as typeof fetch;
    const s = await searchCatalog(createGelatoCatalog('k', fetcher), 'c');
    expect(s.method).toBe('filter');
    expect(s.failure?.status).toBe(503);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('in nepmodus toont de voorbeeldcatalogus met filterfout de terugval', async () => {
    const s = await searchCatalog(mockCatalogProvider, 'voorbeeld-filterfout');
    expect(s.method).toBe('zonder-filter-na-fout');
    expect(s.products.length).toBeGreaterThan(0);
    expect(s.filterFailure?.status).toBe(400);
  });

  it('applyFilters laat producten zonder het attribuut staan', () => {
    const r = applyFilters(
      [
        { productUid: 'a', attributes: { F: 'x' } },
        { productUid: 'b', attributes: { F: 'y' } },
        { productUid: 'c', attributes: {} },
      ],
      { F: ['x'] },
    );
    expect(r.map((p) => p.productUid)).toEqual(['a', 'c']);
  });

  it('product en prijs: alleen GET, prijs met land en munt in de query', async () => {
    const calls: { url: string; method: string }[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method ?? 'GET' });
      return Response.json(String(url).includes('/prices') ? [] : { productUid: 'p' });
    }) as unknown as typeof fetch;
    const c = createGelatoCatalog('k', fetcher);
    await c.getProduct('flat_a/b');
    await c.getPrices('flat_a', 'BE', 'EUR');
    expect(calls).toEqual([
      { url: `${GELATO_PRODUCT_API}/products/flat_a%2Fb`, method: 'GET' },
      { url: `${GELATO_PRODUCT_API}/products/flat_a/prices?country=BE&currency=EUR`, method: 'GET' },
    ]);
  });

  it('een fout of time-out toont een melding zonder de sleutel, en wordt niet herhaald', async () => {
    const fetcher = vi.fn(async () => new Response('nee', { status: 401 })) as unknown as typeof fetch;
    const r = await createGelatoCatalog('sleutel-geheim', fetcher).listCatalogs();
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Gelato antwoordde HTTP 401');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('verdraagt verschillende vormen van het antwoord', () => {
    expect(parseCatalogs([{ catalogUid: 'a', title: 'A' }])).toEqual([{ catalogUid: 'a', title: 'A' }]);
    expect(parseCatalogs({ catalogs: [{ uid: 'b', name: 'B' }] })).toEqual([{ catalogUid: 'b', title: 'B' }]);
    expect(parseProducts({ products: [{ productUid: 'x', attributes: [{ attributeUid: 'Orientation', attributeValueUid: 'hor' }] }] })).toEqual([
      { productUid: 'x', attributes: { Orientation: 'hor' } },
    ]);
    expect(parseProducts({ products: [{ productUid: 'y', attributes: {}, dimensions: { Width: { value: 300, measureUnit: 'mm' } } }] })[0]!.dimensions).toEqual({
      Width: { value: 300, unit: 'mm' },
    });
    expect(parseProducts({ nothing: true })).toEqual([]);
    expect(parseCatalog({ productAttributes: [{ productAttributeUid: 'A', title: 'Aa', values: [{ productAttributeValueUid: 'v', title: 'V' }] }] }, 'fb')).toEqual({
      catalogUid: 'fb',
      title: '',
      attributes: [{ uid: 'A', title: 'Aa', values: [{ uid: 'v', title: 'V' }] }],
    });
    expect(parsePrices({ data: [{ quantity: '1', price: '12.31', currency: 'EUR' }] })).toEqual([{ quantity: 1, price: 12.31, currency: 'EUR', country: null }]);
  });
});

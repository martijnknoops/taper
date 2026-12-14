import { describe, expect, it, vi } from 'vitest';
import { PRODUCT_KEYS, candidatesFor } from '@/lib/integrations/print-catalog';
import { mockCatalogProvider } from '@/lib/integrations/print-catalog/mock';
import { GELATO_PRODUCT_API, createGelatoCatalog, parseCatalogs, parseProducts } from '@/lib/integrations/print-catalog/live';
import { GELATO_PRODUCT_UIDS } from '@/lib/integrations/print/products';

/** Phase 12, C3: Gelato catalogue lookup in /beheer (read-only). */
async function mockProducts() {
  const out = [];
  for (const c of ['posters', 'framed-posters']) {
    const r = await mockCatalogProvider.listProducts(c);
    out.push(...r.data.map((p) => ({ ...p, catalogUid: c })));
  }
  return out;
}

describe('kandidaten per Taper-sleutel', () => {
  it('elke sleutel (staand en liggend) krijgt kandidaten; de beste past op formaat, lijst, papier en richting', async () => {
    const all = await mockProducts();
    expect(PRODUCT_KEYS).toHaveLength(32);
    for (const key of PRODUCT_KEYS) {
      const c = candidatesFor(key, all);
      expect(c.length, key).toBeGreaterThan(0);
      const best = c[0]!.productUid;
      expect(best, key).toContain(key.startsWith('30x40') ? '30x40' : '50x70');
      expect(best, key).toContain(key.includes('zijdeglans') ? 'zijdeglans' : '_mat_');
      expect(best.endsWith(key.endsWith('liggend') ? '_hor' : '_ver'), key).toBe(true);
      if (key.includes('geen-lijst')) expect(best, key).toContain('voorbeeld_poster_');
      else expect(best, key).toContain(key.includes('-zwart') ? 'black' : key.includes('-wit') ? 'white' : 'natural-wood');
    }
  });

  it('een A4-product of een verkeerde lijst komt nooit als kandidaat', async () => {
    const c = candidatesFor('30x40-mat-geen-lijst', await mockProducts(), 100);
    expect(c.every((p) => p.productUid.includes('30x40') && !p.productUid.includes('frame'))).toBe(true);
  });

  it('de voorbeeldgegevens zijn herkenbaar verzonnen en staan niet in products.ts', async () => {
    for (const p of await mockProducts()) expect(p.productUid.startsWith('voorbeeld_')).toBe(true);
    expect(Object.values(GELATO_PRODUCT_UIDS).every((v) => v === 'TODO')).toBe(true);
  });
});

describe('Gelato-catalogus (live client, met een nep-fetch)', () => {
  it('leest catalogi en producten, met paginering, alleen GET/POST naar de product-API met X-API-KEY', async () => {
    const calls: { url: string; method: string; key: string | null; body: unknown }[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url: String(url), method: init?.method ?? 'GET', key: h.get('X-API-KEY'), body });
      if (String(url).endsWith('/catalogs')) return Response.json({ data: [{ catalogUid: 'posters', title: 'Posters' }] });
      const offset = (body as { offset: number }).offset;
      const n = offset === 0 ? 100 : 7;
      return Response.json({ products: Array.from({ length: n }, (_, i) => ({ productUid: `p_${offset + i}`, attributes: { Orientation: 'ver' } })) });
    }) as unknown as typeof fetch;
    const c = createGelatoCatalog('sleutel-test', fetcher);
    expect((await c.listCatalogs()).data).toEqual([{ catalogUid: 'posters', title: 'Posters' }]);
    const r = await c.listProducts('posters');
    expect(r.data).toHaveLength(107);
    expect(r.truncated).toBe(false);
    expect(calls.every((x) => x.url.startsWith(GELATO_PRODUCT_API))).toBe(true);
    expect(calls.every((x) => x.key === 'sleutel-test')).toBe(true);
    expect(calls.some((x) => /order/i.test(x.url))).toBe(false);
    expect(calls[1]).toMatchObject({ method: 'POST', body: { attributeFilters: {}, limit: 100, offset: 0 } });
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
    expect(parseProducts({ nothing: true })).toEqual([]);
  });
});

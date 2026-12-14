import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { GELATO_PRODUCT_UIDS } from '@/lib/integrations/print/products';
import { PRODUCT_KEYS, candidatesFor, catalogProvider, isPosterCatalog, type CatalogProduct } from '@/lib/integrations/print-catalog';

export const metadata: Metadata = { title: 'Beheer: drukker, productcodes', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * "Drukker: productcodes" (phase 12). Read-only: looks up the Gelato catalogue with the key on the server and shows
 * candidate product UIDs for every key in lib/integrations/print/products.ts (portrait and landscape). Martijn chooses;
 * Claude Code puts the chosen codes in the code in a separate task. Never creates an order.
 * Calls Gelato only after clicking "Catalogus ophalen" (?ophalen=1), at most a few calls per catalogue.
 */
export default async function DrukkerPage({ searchParams }: { searchParams: Promise<{ ophalen?: string; catalogus?: string | string[] }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const provider = catalogProvider();
  const fetchNow = sp.ophalen === '1';

  const catalogs = fetchNow ? await provider.listCatalogs() : null;
  const requested = ([] as string[]).concat(sp.catalogus ?? []);
  const chosen = catalogs?.ok ? catalogs.data.filter((c) => (requested.length ? requested.includes(c.catalogUid) : isPosterCatalog(c.catalogUid))) : [];
  const results = await Promise.all(chosen.map(async (c) => ({ catalog: c, res: await provider.listProducts(c.catalogUid) })));
  const all: (CatalogProduct & { catalogUid: string })[] = results.flatMap((r) => r.res.data.map((p) => ({ ...p, catalogUid: r.catalog.catalogUid })));

  return (
    <div className="mx-auto max-w-[1300px]">
      <h1 className="text-[32px]">Drukker: productcodes</h1>
      <p className="mt-2 max-w-[75ch]">
        Hier zoek je in de catalogus van Gelato welke productcode (product-UID) hoort bij elk formaat, papier, lijst en richting van Taper.
        Deze pagina leest alleen: er wordt nooit een bestelling gemaakt. Kies per regel de juiste code en geef je keuze door; Claude Code zet
        ze daarna in <code>lib/integrations/print/products.ts</code>.
      </p>
      {provider.mode === 'mock' && (
        <p className="concept-mark mt-4" data-testid="catalogus-voorbeeld">
          Nepmodus: zonder Gelato-sleutel (of met <code>PRINT_MODE=mock</code>) toont deze pagina <strong>verzonnen voorbeeldgegevens</strong>.
          Elke code begint met &ldquo;voorbeeld_&rdquo; en is niet bruikbaar.
        </p>
      )}

      <form className="mt-5 flex flex-wrap items-end gap-3" method="get">
        <input type="hidden" name="ophalen" value="1" />
        {catalogs?.ok &&
          catalogs.data.map((c) => (
            <label key={c.catalogUid} className="tog text-sm">
              <input type="checkbox" name="catalogus" value={c.catalogUid} defaultChecked={chosen.some((x) => x.catalogUid === c.catalogUid)} />
              {c.title || c.catalogUid} <code className="muted">({c.catalogUid})</code>
            </label>
          ))}
        <button className="btn btn-sm">{fetchNow ? 'Opnieuw ophalen' : 'Catalogus ophalen'}</button>
      </form>

      {catalogs && !catalogs.ok && (
        <p role="alert" className="err mt-4">
          De catalogus kon niet opgehaald worden: {catalogs.error}
        </p>
      )}
      {results.map(
        (r) =>
          (!r.res.ok || r.res.truncated) && (
            <p key={r.catalog.catalogUid} role="alert" className="err mt-2">
              {r.catalog.catalogUid}: {r.res.ok ? 'alleen de eerste 1000 producten getoond.' : r.res.error}
            </p>
          ),
      )}

      {fetchNow && catalogs?.ok && (
        <>
          <p className="muted mt-4 text-sm" data-testid="catalogus-aantal">
            {all.length} producten gelezen uit {chosen.map((c) => c.catalogUid).join(', ') || 'geen catalogus'}.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="tbl" data-testid="productcodes">
              <thead>
                <tr>
                  <th>Taper-sleutel</th>
                  <th>Nu in de code</th>
                  <th>Mogelijke Gelato-codes (beste eerst)</th>
                </tr>
              </thead>
              <tbody>
                {PRODUCT_KEYS.map((key) => {
                  const cands = candidatesFor(key, all);
                  return (
                    <tr key={key} data-sleutel={key}>
                      <td className="whitespace-nowrap font-semibold">{key}</td>
                      <td>
                        <code>{GELATO_PRODUCT_UIDS[key]}</code>
                      </td>
                      <td>
                        {cands.length === 0 ? (
                          <span className="muted">Geen kandidaat gevonden. Kies een andere catalogus of zoek in het Gelato-dashboard.</span>
                        ) : (
                          <ul className="m-0 grid gap-1.5 p-0" style={{ listStyle: 'none' }}>
                            {cands.map((c) => (
                              <li key={c.productUid} data-kandidaat={c.productUid}>
                                <code className="break-all">{c.productUid}</code>
                                <span className="muted block text-[13px]">
                                  {c.catalogUid} ·{' '}
                                  {Object.entries(c.attributes)
                                    .map(([k, v]) => `${k}: ${v}`)
                                    .join(' · ')}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

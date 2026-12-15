import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { formatEuro } from '@/lib/pricing';
import { GELATO_PRODUCT_UIDS } from '@/lib/integrations/print/products';
import {
  CHECK_LABELS,
  PRODUCT_KEYS,
  candidatesFor,
  catalogProvider,
  checkCode,
  filledCodes,
  isPosterCatalog,
  searchCatalog,
  type CatalogInfo,
  type ProductWithCatalog,
} from '@/lib/integrations/print-catalog';
import type { Candidate } from '@/lib/integrations/print-catalog';

export const metadata: Metadata = { title: 'Beheer: drukker, productcodes', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * "Drukker: productcodes" (phase 12). Read-only: looks up the Gelato catalogue with the key on the server and shows
 * candidate product UIDs for every key in lib/integrations/print/products.ts (portrait and landscape). Martijn chooses;
 * Claude Code puts the chosen codes in the code in a separate task. Never creates an order.
 * - "Catalogus ophalen" (?ophalen=1): per catalogue the attributes, then a filtered search paged to the end.
 * - "Ingevulde codes controleren" (?controle=1): per filled-in code the product (dimensions) and the price lookup.
 */
export default async function DrukkerPage({
  searchParams,
}: {
  searchParams: Promise<{ ophalen?: string; controle?: string; catalogus?: string | string[] }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const provider = catalogProvider();
  const fetchNow = sp.ophalen === '1';
  const checkNow = sp.controle === '1';

  const catalogs = fetchNow ? await provider.listCatalogs() : null;
  const requested = ([] as string[]).concat(sp.catalogus ?? []);
  const chosen = catalogs?.ok ? catalogs.data.filter((c) => (requested.length ? requested.includes(c.catalogUid) : isPosterCatalog(c.catalogUid))) : [];
  const searches = await Promise.all(chosen.map(async (c) => ({ uid: c.catalogUid, s: await searchCatalog(provider, c.catalogUid) })));
  const all: ProductWithCatalog[] = searches.flatMap((r) => r.s.products.map((p) => ({ ...p, catalogUid: r.uid })));
  const infos: Record<string, CatalogInfo | null> = Object.fromEntries(searches.map((r) => [r.uid, r.s.catalog]));

  const checks = checkNow ? await Promise.all(filledCodes().map((c) => checkCode(provider, c.key, c.productUid))) : [];

  return (
    <div className="mx-auto max-w-[1300px]">
      <h1 className="text-[32px]">Drukker: productcodes</h1>
      <p className="mt-2 max-w-[75ch]">
        Hier zoek je in de catalogus van Gelato welke productcode (product-UID) hoort bij elk formaat, papier, lijst en richting van Taper.
        Overal Premium-papier van 200 gsm, mat of zijdeglans; lijsten altijd Ready-to-hang, in Black, White of Wood. Deze pagina leest
        alleen: er wordt nooit een bestelling gemaakt. Kies per regel de juiste code en geef je keuze door; Claude Code zet ze daarna in{' '}
        <code>lib/integrations/print/products.ts</code>.
      </p>
      {provider.mode === 'mock' && (
        <p className="concept-mark mt-4" data-testid="catalogus-voorbeeld">
          Nepmodus: zonder Gelato-sleutel (of met <code>PRINT_MODE=mock</code>) toont deze pagina <strong>verzonnen voorbeeldgegevens</strong>.
          Elke code begint met &ldquo;voorbeeld&rdquo; en is niet bruikbaar.
        </p>
      )}

      <section className="mt-6">
        <h2 className="text-[22px]">Ingevulde codes controleren</h2>
        <p className="muted mt-1 max-w-[75ch] text-sm">
          Vraagt per ingevulde code bij Gelato de productgegevens (afmetingen in mm) en de prijs voor 1 stuk naar België op. Alleen lezen, geen
          bestelling. De referentieprijs is de productprijs zonder verzending die je zelf opzocht.
        </p>
        <form method="get" className="mt-3">
          <input type="hidden" name="controle" value="1" />
          <button className="btn btn-sm">{checkNow ? 'Opnieuw controleren' : 'Ingevulde codes controleren'}</button>
        </form>
        {checkNow && (
          <div className="mt-3 overflow-x-auto">
            <table className="tbl" data-testid="codecontrole">
              <thead>
                <tr>
                  <th>Taper-sleutel</th>
                  <th>Code</th>
                  <th>Afmetingen (Gelato)</th>
                  <th>Prijs BE (Gelato)</th>
                  <th>Referentie</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((c) => (
                  <tr key={c.key} data-sleutel={c.key}>
                    <td className="whitespace-nowrap font-semibold">{c.key}</td>
                    <td>
                      <code className="break-all">{c.productUid}</code>
                      {c.inchWarning && (
                        <span role="alert" className="err block text-[13px]">
                          Let op: deze code bevat &ldquo;30x40-inch&rdquo;. Dat is 76 × 102 cm, niet 30 × 40 cm.
                        </span>
                      )}
                    </td>
                    <td>
                      {c.sizeMm ? (
                        <>
                          {c.sizeMm.width} × {c.sizeMm.height} mm{' '}
                          {c.sizeOk ? <span className="font-semibold">klopt</span> : <span className="err">wijkt af van het formaat</span>}
                          {c.orientationOk === false && <span className="err block text-[13px]">breedte/hoogte passen niet bij de richting</span>}
                        </>
                      ) : (
                        <span className="muted">{c.sizeNote}</span>
                      )}
                    </td>
                    <td>
                      {c.gelatoCents !== null ? formatEuro(c.gelatoCents) : <span className="muted">{c.priceNote}</span>}
                      {c.priceDeltaCents !== null &&
                        (c.priceDeltaCents === 0 ? (
                          <span className="font-semibold block text-[13px]">gelijk aan de referentie</span>
                        ) : (
                          <span className="err block text-[13px]" data-afwijking={c.priceDeltaCents}>
                            afwijking {c.priceDeltaCents > 0 ? '+' : '−'}
                            {formatEuro(Math.abs(c.priceDeltaCents))}
                          </span>
                        ))}
                    </td>
                    <td>{c.referenceCents !== null ? formatEuro(c.referenceCents) : <span className="muted">geen</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-[22px]">Kandidaten zoeken</h2>
        <form className="mt-3 flex flex-wrap items-end gap-3" method="get">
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
        {searches.map(
          (r) =>
            (r.s.error || r.s.truncated) && (
              <p key={r.uid} role="alert" className="err mt-2">
                {r.uid}: {r.s.error ?? 'veiligheidsgrens bereikt, niet alle pagina’s gelezen.'}
              </p>
            ),
        )}

        {fetchNow && catalogs?.ok && (
          <>
            <ul className="muted mt-4 text-sm" data-testid="catalogus-aantal">
              {searches.map((r) => (
                <li key={r.uid}>
                  {r.uid}: {r.s.products.length} producten in {r.s.pages} {r.s.pages === 1 ? 'pagina' : 'pagina’s'}
                  {Object.keys(r.s.filters).length > 0 && !r.s.fellBack
                    ? `, gefilterd op ${Object.entries(r.s.filters)
                        .map(([k, v]) => `${r.s.catalog?.attributes.find((a) => a.uid === k)?.title || k} (${v.length})`)
                        .join(' en ')}`
                    : r.s.fellBack
                      ? ', filter vond niets: alle producten gelezen'
                      : ', zonder filter: alle producten gelezen'}
                  .
                </li>
              ))}
              {searches.length === 0 && <li>Geen catalogus gekozen.</li>}
            </ul>
            <div className="mt-3 overflow-x-auto">
              <table className="tbl" data-testid="productcodes">
                <thead>
                  <tr>
                    <th>Taper-sleutel</th>
                    <th>Nu in de code</th>
                    <th>Mogelijke Gelato-codes</th>
                  </tr>
                </thead>
                <tbody>
                  {PRODUCT_KEYS.map((key) => {
                    const { exact, near } = candidatesFor(key, all, infos);
                    return (
                      <tr key={key} data-sleutel={key}>
                        <td className="whitespace-nowrap font-semibold">{key}</td>
                        <td>
                          <code className="break-all">{GELATO_PRODUCT_UIDS[key]}</code>
                        </td>
                        <td>
                          {exact.length > 0 ? (
                            <CandidateList items={exact} />
                          ) : near.length > 0 ? (
                            <>
                              <span className="err block text-[13px]">Geen exacte match. Dichtstbij (met wat ontbreekt):</span>
                              <CandidateList items={near} />
                            </>
                          ) : (
                            <span className="muted">Geen kandidaat gevonden. Kies een andere catalogus of zoek in het Gelato-dashboard.</span>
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
      </section>
    </div>
  );
}

function CandidateList({ items }: { items: Candidate[] }) {
  return (
    <ul className="m-0 grid gap-1.5 p-0" style={{ listStyle: 'none' }}>
      {items.map((c) => (
        <li key={`${c.catalogUid}:${c.productUid}`} data-kandidaat={c.productUid} data-exact={c.missing.length === 0 ? '1' : '0'}>
          <code className="break-all">{c.productUid}</code> <strong className="text-[13px]">{c.gsm !== null ? `${c.gsm} gsm` : 'gsm onbekend'}</strong>
          {c.missing.length > 0 && <span className="err block text-[13px]">ontbreekt: {c.missing.map((m) => CHECK_LABELS[m]).join(', ')}</span>}
          <span className="muted block text-[13px]">
            {c.catalogUid} · {c.values.map((v) => `${v.attributeTitle}: ${v.valueTitle}`).join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  );
}

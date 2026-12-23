import type { Metadata } from 'next';
import { Fragment } from 'react';
import { requireAdmin } from '@/lib/admin/auth';
import { env } from '@/lib/env';
import { printumoCodes } from '@/lib/integrations/print/printumo-body';
import { productKey } from '@/lib/integrations/print/products';
import { FRAME_LABELS } from '@/lib/frame-labels';
import { FORMATS, FRAMES, PAPER, formatEuro, type Format, type Frame } from '@/lib/pricing';
import { GELATO_PRODUCT_UIDS } from '@/lib/integrations/print/products';
import {
  CHECK_LABELS,
  PRODUCT_KEYS,
  candidatesFor,
  catalogProvider,
  SEARCH_METHOD_LABELS,
  checkCode,
  codeCheckFailed,
  filledCodes,
  inspectCode,
  isPosterCatalog,
  searchCatalog,
  type CatalogInfo,
  type ProductWithCatalog,
} from '@/lib/integrations/print-catalog';
import { deliveryRange, lookUpDeliveryTimes } from '@/lib/print/delivery';
import type { Candidate, CodeInspection, RequestFailure } from '@/lib/integrations/print-catalog';

export const metadata: Metadata = { title: 'Beheer: drukker, productcodes', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * "Drukker: productcodes" (phase 12). Read-only: looks up the Gelato catalogue with the key on the server and shows
 * candidate product UIDs for every key in lib/integrations/print/products.ts (portrait and landscape). Martijn chooses;
 * Claude Code puts the chosen codes in the code in a separate task. Never creates an order.
 * - "Catalogus ophalen" (?ophalen=1): per catalogue the attributes, then a filtered search paged to the end.
 *   A 4xx on the filtered search falls back to reading every page without filters and filtering in code.
 * - "Ingevulde codes controleren" (?controle=1): per filled-in code the product (dimensions) and the price lookup.
 * - "Code handmatig controleren" (?code=...): any pasted product UID, same read-only lookups.
 * - "Levertijden opvragen" (?levertijden=1): four quotes (phase 15), so Martijn can choose the general delivery time.
 * With Printumo as the active printer the page only explains and shows the codes: it has no catalogue or delivery quote.
 * Errors show Gelato's response body (max 500 characters) and the request sent, never headers or the key.
 */
export default async function DrukkerPage({
  searchParams,
}: {
  searchParams: Promise<{ ophalen?: string; controle?: string; levertijden?: string; code?: string; catalogus?: string | string[] }>;
}) {
  await requireAdmin();
  if (env().printPartner === 'printumo') return <PrintumoInfo />;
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
  const manualCode = typeof sp.code === 'string' && sp.code.trim() ? sp.code.slice(0, 300) : null;
  const inspection = manualCode ? await inspectCode(provider, manualCode) : null;

  const deliveryRows = sp.levertijden === '1' ? await lookUpDeliveryTimes() : null;
  const range = deliveryRows ? deliveryRange(deliveryRows) : null;

  return (
    <div className="mx-auto max-w-[1300px]">
      <h1 className="text-[32px]">Drukker: productcodes</h1>
      <p className="mt-2 max-w-[75ch]">
        Hier zoek je in de catalogus van Gelato welke productcode (product-UID) hoort bij elk formaat, papier, lijst en richting van Taper.
        Overal Premium-papier van 200 gsm. Nieuwe bestellingen zijn altijd mat; de codes voor zijdeglans blijven voor oudere bestellingen. Lijsten altijd Ready-to-hang (catalogus <code>mounted-framed-posters</code>), in black, white of natural-wood. Deze pagina leest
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
          Vraagt per ingevulde code (alle 32) bij Gelato op of ze bestaat, de ProductStatus (moet &ldquo;activated&rdquo; zijn), de
          afmetingen in mm en de prijs voor 1 stuk naar België. Alleen lezen, geen bestelling. De referentieprijs is de productprijs zonder
          verzending die je zelf opzocht (lijsten: Ready-to-hang; liggend = staand). Een rode regel moet je nakijken.
        </p>
        <form method="get" className="mt-3">
          <input type="hidden" name="controle" value="1" />
          <button className="btn btn-sm">{checkNow ? 'Opnieuw controleren' : 'Ingevulde codes controleren'}</button>
        </form>
        {checkNow && (
          <p className="mt-3 text-sm" data-testid="codecontrole-samenvatting">
            {checks.filter(codeCheckFailed).length === 0
              ? `Alle ${checks.length} codes: geen problemen gevonden.`
              : `${checks.filter(codeCheckFailed).length} van ${checks.length} codes moeten nagekeken worden (rood).`}{' '}
            {checks.filter((c) => c.exists === null).length > 0 && `${checks.filter((c) => c.exists === null).length} konden niet nagegaan worden.`}
          </p>
        )}
        {checkNow && (
          <div className="mt-3 overflow-x-auto">
            <table className="tbl" data-testid="codecontrole">
              <thead>
                <tr>
                  <th>Taper-sleutel</th>
                  <th>Code</th>
                  <th>Bestaat</th>
                  <th>Status</th>
                  <th>Afmetingen (Gelato)</th>
                  <th>Prijs BE (Gelato)</th>
                  <th>Referentie</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((c) => (
                  <tr
                    key={c.key}
                    data-sleutel={c.key}
                    data-rood={codeCheckFailed(c) ? '1' : '0'}
                    style={codeCheckFailed(c) ? { background: 'color-mix(in srgb, #c0262d 12%, transparent)' } : undefined}
                  >
                    <td className="whitespace-nowrap font-semibold">
                      {codeCheckFailed(c) && <span className="err">✗ </span>}
                      {c.key}
                    </td>
                    <td>
                      <code className="break-all">{c.productUid}</code>
                      {c.inchWarning && (
                        <span role="alert" className="err block text-[13px]">
                          Let op: deze code bevat &ldquo;30x40-inch&rdquo;. Dat is 76 × 102 cm, niet 30 × 40 cm.
                        </span>
                      )}
                      {c.sizeInCodeOk === false && <span className="err block text-[13px]">frs_/pf_ in de code passen niet bij het formaat</span>}
                    </td>
                    <td>
                      {c.exists === true ? (
                        <span className="font-semibold">ja</span>
                      ) : c.exists === false ? (
                        <strong className="err">nee</strong>
                      ) : (
                        <span className="muted">?</span>
                      )}
                      {c.existsNote && <span className={`block text-[13px] ${c.exists === false ? 'err' : 'muted'}`}>{c.existsNote}</span>}
                    </td>
                    <td>
                      {c.exists !== true ? (
                        <span className="muted">–</span>
                      ) : c.isActivated ? (
                        <span className="font-semibold">{c.status}</span>
                      ) : (
                        <strong className="err">{c.status ?? 'niet gevonden'} (moet activated zijn)</strong>
                      )}
                    </td>
                    <td>
                      {c.sizeMm ? (
                        <>
                          {c.sizeMm.width} × {c.sizeMm.height} mm{' '}
                          {c.sizeOk === true ? (
                            <span className="font-semibold">klopt</span>
                          ) : c.sizeOk === false ? (
                            <span className="err">wijkt af van het formaat</span>
                          ) : (
                            <span className="muted block text-[13px]">{c.sizeNote}</span>
                          )}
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
        <h2 className="text-[22px]">Levertijden opvragen</h2>
        <p className="muted mt-1 max-w-[75ch] text-sm">
          Vraagt bij Gelato een offerte voor een poster 30 × 40 zonder lijst en een 50 × 70 met lijst, naar een voorbeeldadres in Brussel en in
          Utrecht. Alleen lezen, geen bestelling. Taper gebruikt de goedkoopste verzendmethode (vet). Tel zelf de tijd erbij die jij nodig hebt
          om een bestelling na te kijken en te bevestigen, en geef daarna de tekst voor de algemene levertermijn door.
        </p>
        <form method="get" className="mt-3">
          <input type="hidden" name="levertijden" value="1" />
          <button className="btn btn-sm">{deliveryRows ? 'Opnieuw opvragen' : 'Levertijden opvragen'}</button>
        </form>
        {deliveryRows && (
          <>
            <p className="mt-3" data-testid="levertijden-samenvatting">
              {range ? (
                <>
                  Goedkoopste methode, alles samen: minimaal <strong>{range.minDays}</strong> en maximaal <strong>{range.maxDays}</strong> dagen.
                </>
              ) : (
                'Geen levertijden ontvangen.'
              )}
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="tbl" data-testid="levertijden">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Land</th>
                    <th>Verzendmethode</th>
                    <th>Dagen (min–max)</th>
                    <th>Datums (min–max)</th>
                    <th>Verzendprijs (Gelato)</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryRows.map((r) =>
                    r.error ? (
                      <tr key={`${r.product}-${r.country}`}>
                        <td>{r.product}</td>
                        <td>{r.country}</td>
                        <td colSpan={4}>
                          <span className="err">{r.error}</span>
                          <details>
                            <summary>Verzoek en antwoord</summary>
                            <pre className="m-0 whitespace-pre-wrap break-all text-[13px]">{JSON.stringify(r.call, null, 2)}</pre>
                          </details>
                        </td>
                      </tr>
                    ) : (
                      r.methods.map((m) => (
                        <tr key={`${r.product}-${r.country}-${m.uid}`} className={m.uid === r.chosen?.uid ? 'font-semibold' : ''}>
                          <td>{r.product}</td>
                          <td>{r.country}</td>
                          <td>
                            {m.name} <span className="muted text-[13px]">({m.type || m.uid})</span>
                          </td>
                          <td>
                            {m.minDeliveryDays ?? '?'}–{m.maxDeliveryDays ?? '?'}
                          </td>
                          <td>
                            {m.minDeliveryDate ?? '?'} – {m.maxDeliveryDate ?? '?'}
                          </td>
                          <td>{m.price === null ? '?' : `${m.price} ${m.currency}`}</td>
                        </tr>
                      ))
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-[22px]">Code handmatig controleren</h2>
        <form method="get" className="mt-3 flex flex-wrap items-end gap-3">
          <div className="fld min-w-[min(100%,560px)]">
            <label htmlFor="code">Product-UID</label>
            <input id="code" name="code" defaultValue={manualCode ?? ''} placeholder="flat_300x400-mm-12x16-inch_…" maxLength={300} autoComplete="off" spellCheck={false} />
          </div>
          <button className="btn btn-sm">Controleren</button>
        </form>
        {inspection && <InspectionView i={inspection} />}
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
          <div role="alert" className="err mt-4">
            De catalogus kon niet opgehaald worden: {catalogs.error}
            <FailureView f={catalogs.failure} />
          </div>
        )}
        {searches.map(
          (r) =>
            (r.s.error || r.s.truncated) && (
              <div key={r.uid} role="alert" className="err mt-2" data-fout={r.uid}>
                {r.uid}: {r.s.error ?? 'veiligheidsgrens bereikt, niet alle pagina’s gelezen.'}
                <FailureView f={r.s.failure} />
              </div>
            ),
        )}

        {fetchNow && catalogs?.ok && (
          <>
            <ul className="muted mt-4 text-sm" data-testid="catalogus-aantal">
              {searches.map((r) => (
                <li key={r.uid} data-methode={r.s.method}>
                  {r.uid}: {r.s.products.length} producten
                  {r.s.method !== 'filter' && r.s.method !== 'zonder-filter' ? ` (van ${r.s.read} gelezen)` : ''} in {r.s.pages}{' '}
                  {r.s.pages === 1 ? 'aanvraag' : 'aanvragen'}. Methode: {SEARCH_METHOD_LABELS[r.s.method]}
                  {Object.keys(r.s.filters).length > 0 &&
                    `; filter op ${Object.entries(r.s.filters)
                      .map(([k, v]) => `${r.s.catalog?.attributes.find((a) => a.uid === k)?.title || k} (${v.length})`)
                      .join(' en ')}`}
                  .
                  {r.s.filterFailure && (
                    <details className="mt-1">
                      <summary>Fout van de zoekopdracht met filters (HTTP {r.s.filterFailure.status ?? 'geen antwoord'})</summary>
                      <FailureView f={r.s.filterFailure} />
                    </details>
                  )}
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

/** What was sent and what Gelato answered. Built from RequestFailure, which never holds headers or the API key. */
function FailureView({ f }: { f: RequestFailure | null | undefined }) {
  if (!f) return null;
  return (
    <div className="mt-1 text-[13px]" data-testid="gelato-fout">
      <div>
        Verzonden: <code className="break-all">{f.request.method} {f.request.url}</code>
      </div>
      {f.request.body != null && <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-all">{JSON.stringify(f.request.body, null, 2)}</pre>}
      <div>Antwoord van Gelato{f.status !== null ? ` (HTTP ${f.status})` : ''}:</div>
      <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-all">{f.responseBody || '(leeg)'}</pre>
    </div>
  );
}

const HIGHLIGHT_LABELS: Record<CodeInspection['highlights'][number]['label'], string> = {
  formaat: 'Formaat',
  papier: 'Papier',
  lijstkleur: 'Lijstkleur',
  assemblage: 'Assemblage',
  richting: 'Richting',
};

function InspectionView({ i }: { i: CodeInspection }) {
  if (i.invalid)
    return (
      <p role="alert" className="err mt-3">
        {i.invalid}
      </p>
    );
  return (
    <div className="mt-3" data-testid="handmatige-controle">
      <p>
        <code className="break-all">{i.productUid}</code>
      </p>
      {i.inchWarning && (
        <p role="alert" className="err">
          Let op: deze code bevat &ldquo;30x40-inch&rdquo;. Dat is 76 × 102 cm, niet 30 × 40 cm.
        </p>
      )}
      {i.productError ? (
        <div role="alert" className="err">
          Product niet opgehaald: {i.productError}
          <FailureView f={i.productFailure} />
        </div>
      ) : (
        <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm" style={{ gridTemplateColumns: 'max-content 1fr' }}>
          <dt className="font-semibold">Afmetingen</dt>
          <dd className="m-0">
            {i.sizeMm
              ? `${i.sizeMm.width} × ${i.sizeMm.height} mm`
              : Object.keys(i.dimensions).length
                ? Object.entries(i.dimensions).map(([n, d]) => `${n} ${d.value} ${d.unit}`).join(', ')
                : 'Gelato gaf geen afmetingen.'}
          </dd>
          <dt className="font-semibold">Papiergewicht</dt>
          <dd className="m-0">{i.gsm !== null ? `${i.gsm} gsm` : 'onbekend'}</dd>
          {i.highlights.map((h) => (
            <Fragment key={h.attribute}>
              <dt className="font-semibold">
                {HIGHLIGHT_LABELS[h.label]}
              </dt>
              <dd className="m-0">
                {h.value} <span className="muted">({h.attribute})</span>
              </dd>
            </Fragment>
          ))}
          <dt className="font-semibold">Prijs BE (1 stuk)</dt>
          <dd className="m-0">
            {i.priceCents !== null ? formatEuro(i.priceCents) : <span className="muted">{i.priceNote}</span>}
            <FailureView f={i.priceFailure} />
          </dd>
          <dt className="font-semibold">Alle attributen</dt>
          <dd className="m-0 muted">
            {Object.entries(i.attributes)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' · ') || 'geen'}
          </dd>
        </dl>
      )}
      {i.productError && (
        <p className="mt-1 text-sm">
          Prijs BE (1 stuk): {i.priceCents !== null ? formatEuro(i.priceCents) : <span className="muted">{i.priceNote}</span>}
        </p>
      )}
    </div>
  );
}

function PrintumoInfo() {
  return (
    <div className="mx-auto max-w-[900px]" data-testid="drukker-printumo">
      <h1 className="text-[32px]">Drukker: Printumo</h1>
      <p className="mt-2 max-w-[75ch]">
        Printumo is hier de actieve drukker{env().platform.vercelEnv === 'production' ? '' : ' (test met een sandbox-sleutel)'}. Na de betaling wacht elke bestelling tot jij
        ze in het beheer bevestigt; pas dan gaat ze naar Printumo. Printumo geeft geen levertijd per bestelling, dus de klant ziet de algemene termijn. De
        controle van productcodes en &ldquo;Levertijden opvragen&rdquo; zijn alleen voor Gelato.
      </p>
      <p className="mt-2 max-w-[75ch]">
        Deze codes stuurt Taper mee. Nakijken doe je op je eigen computer met <code>npx tsx scripts/printumo-check.ts</code>: dat leest
        alleen, er wordt niets besteld.
      </p>
      <table className="tbl mt-4">
        <thead>
          <tr>
            <th>Poster</th>
            <th>size_id</th>
            <th>framing_id</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(FORMATS) as Format[]).flatMap((format) =>
            (Object.keys(FRAMES) as Frame[]).map((frame) => {
              const codes = printumoCodes(productKey(format, PAPER, frame));
              return (
                <tr key={`${format}-${frame}`}>
                  <td>
                    {FORMATS[format].label}, {FRAME_LABELS[frame].toLowerCase()}
                  </td>
                  <td>{'error' in codes ? codes.error : codes.size_id}</td>
                  <td>{'error' in codes ? '' : codes.framing_id}</td>
                </tr>
              );
            }),
          )}
        </tbody>
      </table>
    </div>
  );
}

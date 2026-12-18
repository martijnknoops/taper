import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/auth';
import { orderDetail } from '@/lib/admin/queries';
import { allowedTargets, isPaidStatus, STATUS_LABELS } from '@/lib/orders/status';
import { payments as paymentProvider } from '@/lib/integrations/payments';
import { FORMATS, PAPERS, formatEuro, priceBreakdown } from '@/lib/pricing';
import { FRAME_LABELS } from '@/lib/frame-labels';
import { designSummary, productFor } from '@/lib/poster/product';
import { NotForSaleError } from '@/lib/pricing';
import { STYLE_INFO } from '@/lib/poster/render';
import { Poster } from '@/components/poster/Poster';
import { StatusPill } from '@/components/admin/StatusPill';
import { AdminForm } from '@/components/admin/AdminForm';
import { PrintPanel } from '@/components/admin/PrintPanel';
import { addNoteAction, cancelOrderAction, changeStatusAction, resendMailAction, setTrackingAction } from '@/app/beheer/actions';
import { findGiftCard } from '@/lib/gift-cards/ledger';
import { canPayAgain } from '@/lib/orders/checkout';
import { fullName, streetLine } from '@/lib/orders/address';
import type { Address } from '@/db/schema';

export const metadata: Metadata = { title: 'Beheer: bestelling', robots: { index: false } };

const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Brussels' });

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const d = await orderDetail(id);
  if (!d) notFound();
  const { order: o, items, payments, events, mails, printJobs, tester } = d;
  const item = items[0];
  let price: ReturnType<typeof priceBreakdown> | null = null;
  try {
    price = item ? priceBreakdown(productFor(item, item.posterConfig), o.shippingAddress.country, item.quantity) : null;
  } catch (e) {
    // A price that is (again) TODO: the stored amounts below still show what the customer paid.
    if (!(e instanceof NotForSaleError)) throw e;
  }
  const targets = allowedTargets(o.status, 'admin').filter((s) => s !== 'geannuleerd');
  const canCancel = allowedTargets(o.status, 'admin').includes('geannuleerd');
  const provider = paymentProvider();
  const giftCard = o.giftCardCode ? await findGiftCard(o.giftCardCode) : null;

  const mailTypes = [
    isPaidStatus(o.status) || (['geannuleerd', 'terugbetaald'].includes(o.status) && payments.some((p) => p.status === 'paid')) ? 'bestelbevestiging' : null,
    o.status === 'betaling_mislukt' ? 'betaling_mislukt' : null,
    o.status === 'verlopen' ? 'betaling_verlopen' : null,
    o.status === 'geannuleerd' && (await canPayAgain(o)) ? 'betaling_geannuleerd' : null,
    ['verzonden', 'geleverd'].includes(o.status) ? 'verzonden' : null,
  ].filter(Boolean) as string[];

  // Timeline: events + mails, oldest first.
  const timeline = [
    ...events.map((e) => ({ at: e.createdAt, kind: e.type, who: e.actor, text: describeEvent(e), key: `e${e.id}` })),
    ...mails.map((m) => ({ at: m.createdAt, kind: 'mail', who: 'systeem', text: `Mail ${m.type} naar ${m.recipient}: ${m.status}${m.error ? ` (${m.error})` : ''}`, key: `m${m.id}` })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="mx-auto max-w-[1300px]">
      <p className="muted text-sm">
        <Link href="/beheer/bestellingen">← Alle bestellingen</Link>
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[32px]">{o.number}</h1>
        <StatusPill status={o.status} />
        {o.discountCode && <span className="pill">Kortingscode{tester ? `: ${tester}` : ''}</span>}
        {o.giftCardCode && <span className="pill">Cadeaubon</span>}
        <span className="muted text-sm">aangemaakt {fmt.format(o.createdAt)}</span>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <section className="blk grid gap-4 sm:grid-cols-2">
            <div>
              <h2 className="mb-2 text-lg">Klant</h2>
              <p className="m-0">
                {o.name}
                <br />
                <a href={`mailto:${o.email}`}>{o.email}</a>
                {o.phone && (
                  <>
                    <br />
                    {o.phone}
                  </>
                )}
              </p>
              <h3 className="mb-1 mt-4 text-base">Factuuradres</h3>
              <AddressText a={o.billingAddress} />
            </div>
            <div>
              <h2 className="mb-2 text-lg">Levering</h2>
              <AddressText a={o.shippingAddress} />
              <h3 className="mb-1 mt-4 text-base">Cadeau</h3>
              {o.isGift ? (
                <p className="m-0">
                  Ja{o.giftMessage ? `: "${o.giftMessage}"` : ', zonder boodschap'}
                  {/* Gift wrap is not for sale (PRICES.giftWrap = null): only shown if an order ever has it. */}
                  {o.giftWrap && (
                    <>
                      <br />
                      Cadeauverpakking: ja
                    </>
                  )}
                </p>
              ) : (
                <p className="m-0">Nee</p>
              )}
            </div>
          </section>

          {item && price && (
            <section className="blk grid gap-5 sm:grid-cols-[220px_1fr]">
              <div className="w-[220px] max-w-full">
                <Poster config={item.posterConfig} format={item.format} frame={item.frame} label="Poster van deze bestelling" />
              </div>
              <div>
                <h2 className="mb-2 text-lg">Poster en prijs</h2>
                <p className="m-0 text-[15px]">
                  &ldquo;{item.posterConfig.texts.title}&rdquo; · <span data-testid="ontwerp">{designSummary(item.posterConfig, STYLE_INFO[item.posterConfig.options.style].label)}</span>
                  <br />
                  {FORMATS[item.format].label} · {FRAME_LABELS[item.frame]} · {PAPERS[item.paper].label} · {item.quantity}×
                  <br />
                  Privacyzone {item.posterConfig.multi ? item.posterConfig.multi.legs.map((l) => `${l.trimmedStartM}/${l.trimmedEndM} m`).join(', ') : `${item.posterConfig.route.trimmedM} m`} · verhaal: {item.posterConfig.storySource}
                </p>
                <table className="tbl mt-3">
                  <tbody>
                    {price.lines.map((l) => (
                      <tr key={l.label}>
                        <td>{l.label}</td>
                        <td className="text-right">{formatEuro(l.cents)}</td>
                      </tr>
                    ))}
                    <tr>
                      <td>Verzending</td>
                      <td className="text-right">{formatEuro(o.shippingCents)}</td>
                    </tr>
                    {o.discountCode && (
                      <tr>
                        <td>Kortingscode {o.discountCode}</td>
                        <td className="text-right">{formatEuro(-o.discountCents)}</td>
                      </tr>
                    )}
                    {giftCard && (
                      <tr data-testid="betaald-met-bon">
                        <td>
                          Cadeaubon <Link href={`/beheer/cadeaubonnen/${giftCard.id}`}>{giftCard.code}</Link> (saldo nu {formatEuro(giftCard.balanceCents)})
                        </td>
                        <td className="text-right">{formatEuro(-o.giftCardCents)}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="font-bold">{giftCard ? 'Via Mollie (opgeslagen)' : 'Totaal (opgeslagen)'}</td>
                      <td className="text-right font-bold">{formatEuro(o.totalCents)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="blk">
            <h2 className="mb-2 text-lg">Betalingen (Mollie)</h2>
            {payments.length ? (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Mollie-id</th>
                    <th>Status</th>
                    <th className="text-right">Bedrag</th>
                    <th>Aangemaakt</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono text-[13px]">{p.molliePaymentId}</td>
                      <td>{p.status}</td>
                      <td className="text-right">{formatEuro(p.amountCents)}</td>
                      <td>{fmt.format(p.createdAt)}</td>
                      <td>
                        <a href={provider.dashboardUrl(p.molliePaymentId)} target="_blank" rel="noopener noreferrer">
                          Open in Mollie
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted m-0">{o.giftCardCode && o.totalCents === 0 ? 'Geen: de cadeaubon dekt het hele bedrag.' : 'Nog geen betaling.'}</p>
            )}
            <p className="muted mb-0 mt-3 text-sm">Terugbetalen gebeurt in het Mollie-dashboard. Zet daarna hier de status op &ldquo;Terugbetaald&rdquo;.{o.giftCardCode && ' Het deel van de cadeaubon komt bij annuleren of terugbetalen vanzelf weer op de bon: betaal alleen het Mollie-bedrag terug.'}</p>
          </section>

          <PrintPanel order={o} jobs={printJobs} />

          <section className="blk">
            <h2 className="mb-3 text-lg">Tijdlijn</h2>
            <ol className="m-0 grid list-none gap-2 p-0" data-testid="tijdlijn">
              {timeline.map((t) => (
                <li key={t.key} className="grid grid-cols-[8.5rem_1fr] gap-3 border-b border-rule pb-2 text-[14px]">
                  <span className="muted whitespace-nowrap">{fmt.format(t.at)}</span>
                  <span>
                    <span className="pill mr-2">{t.kind}</span>
                    {t.text} <span className="muted">· {t.who}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="grid gap-5">
          <section className="blk">
            <h2 className="mb-2 text-lg">Status aanpassen</h2>
            {targets.length ? (
              <AdminForm action={changeStatusAction}>
                <input type="hidden" name="orderId" value={o.id} />
                <div className="fld m-0">
                  <label htmlFor="to">Nieuwe status</label>
                  <select id="to" name="to" required defaultValue="">
                    <option value="" disabled>
                      Kies…
                    </option>
                    {targets.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld m-0">
                  <label htmlFor="reason">Reden (verplicht)</label>
                  <input id="reason" name="reason" required minLength={3} maxLength={500} />
                </div>
                <button className="btn btn-sm">Status opslaan</button>
              </AdminForm>
            ) : (
              <p className="muted m-0">Vanuit deze status kan je niets manueel kiezen.</p>
            )}
            <p className="muted mb-0 mt-2 text-[13px]">Betaald zetten kan alleen via Mollie of een cadeaubon, nooit manueel.</p>
          </section>

          {canCancel && (
            <section className="blk">
              <h2 className="mb-2 text-lg">Annuleren</h2>
              <AdminForm action={cancelOrderAction} confirmText="Ja, annuleer deze bestelling">
                <input type="hidden" name="orderId" value={o.id} />
                <div className="fld m-0">
                  <label htmlFor="cancel-reason">Reden (verplicht)</label>
                  <input id="cancel-reason" name="reason" required minLength={3} maxLength={500} />
                </div>
                <button className="btn btn-sm btn-alt">Bestelling annuleren</button>
              </AdminForm>
            </section>
          )}

          <section className="blk">
            <h2 className="mb-2 text-lg">Mail opnieuw versturen</h2>
            {mailTypes.length ? (
              <AdminForm action={resendMailAction}>
                <input type="hidden" name="orderId" value={o.id} />
                <div className="fld m-0">
                  <label htmlFor="mailtype">Welke mail</label>
                  <select id="mailtype" name="type">
                    {mailTypes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="btn btn-sm btn-alt">Opnieuw versturen</button>
              </AdminForm>
            ) : (
              <p className="muted m-0">Er is nog geen klantmail voor deze status.</p>
            )}
          </section>

          <section className="blk">
            <h2 className="mb-2 text-lg">Track-en-trace</h2>
            <AdminForm action={setTrackingAction}>
              <input type="hidden" name="orderId" value={o.id} />
              <div className="fld m-0">
                <label htmlFor="trackingUrl">Link</label>
                <input id="trackingUrl" name="trackingUrl" type="url" defaultValue={o.trackingUrl ?? ''} placeholder="https://" />
              </div>
              <button className="btn btn-sm btn-alt">Opslaan</button>
            </AdminForm>
          </section>

          <section className="blk">
            <h2 className="mb-2 text-lg">Interne notitie</h2>
            <AdminForm action={addNoteAction}>
              <input type="hidden" name="orderId" value={o.id} />
              <div className="fld m-0">
                <label htmlFor="note">Notitie</label>
                <textarea id="note" name="note" required maxLength={2000} className="min-h-24" />
              </div>
              <button className="btn btn-sm btn-alt">Notitie toevoegen</button>
            </AdminForm>
          </section>
        </aside>
      </div>
    </div>
  );
}

function AddressText({ a }: { a: Address }) {
  return (
    <p className="m-0">
      {fullName(a)}
      <br />
      {streetLine(a)}
      <br />
      {a.postalCode} {a.city}
      <br />
      {a.country === 'BE' ? 'België' : 'Nederland'}
    </p>
  );
}

function describeEvent(e: { type: string; fromStatus: string | null; toStatus: string | null; reason: string | null; data: unknown }): string {
  if (e.type === 'status') return `${e.fromStatus ?? '–'} → ${e.toStatus}${e.reason ? `: ${e.reason}` : ''}`;
  if (e.type === 'mail') {
    const d = (e.data ?? {}) as { type?: string; status?: string };
    return `Mail ${d.type ?? ''} ${d.status ?? ''}${e.reason ? `: ${e.reason}` : ''}`;
  }
  return e.reason ?? e.type;
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/auth';
import { AdminForm } from '@/components/admin/AdminForm';
import { GiftCardPill } from '@/components/admin/GiftCardPill';
import {
  correctGiftCardAction,
  disableGiftCardAction,
  resendGiftCardMailAction,
  setGiftCardRecipientAction,
} from '@/app/beheer/actions';
import { formatDay } from '@/lib/gift-card';
import { giftCardDetail } from '@/lib/gift-cards/admin';
import { giftCardReference } from '@/lib/gift-cards/purchase';
import { payments } from '@/lib/integrations/payments';
import { formatEuro } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Beheer: cadeaubon', robots: { index: false } };

const MOVES = { aankoop: 'Aankoop', gebruik: 'Gebruik', vrijgave: 'Vrijgave', correctie: 'Correctie' } as const;
const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Brussels' });

export default async function GiftCardPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const d = await giftCardDetail(id);
  if (!d) notFound();
  const { card: c, moves, mails } = d;
  return (
    <div className="mx-auto max-w-[1300px]">
      <p className="muted text-sm">
        <Link href="/beheer/cadeaubonnen">← Alle cadeaubonnen</Link>
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[28px]">{c.code ?? 'Cadeaubon zonder code'}</h1>
        <GiftCardPill card={c} />
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <section className="blk overflow-x-auto">
            <table className="tbl" data-testid="bon-gegevens">
              <tbody>
                <tr>
                  <td>Bedrag</td>
                  <td>{formatEuro(c.amountCents)}</td>
                </tr>
                <tr>
                  <td>Saldo</td>
                  <td className="font-bold" data-testid="bon-saldo">
                    {formatEuro(c.balanceCents)}
                  </td>
                </tr>
                <tr>
                  <td>Geldig tot en met</td>
                  <td>{c.expiresOn ? formatDay(c.expiresOn) : `${c.validMonths} maanden na de betaling`}</td>
                </tr>
                <tr>
                  <td>Koper</td>
                  <td>
                    {c.buyerName} · <a href={`mailto:${c.buyerEmail}`}>{c.buyerEmail}</a>
                  </td>
                </tr>
                <tr>
                  <td>Ontvanger</td>
                  <td>
                    {c.recipientName}
                    {c.recipientEmail && ` · ${c.recipientEmail}`}
                  </td>
                </tr>
                <tr>
                  <td>Boodschap</td>
                  <td>{c.message ?? '(geen)'}</td>
                </tr>
                <tr>
                  <td>Bon mailen</td>
                  <td>
                    {c.sendTo === 'koper' ? 'naar de koper' : `naar de ontvanger op ${formatDay(c.sendOn!)}`}
                    {c.sentAt ? `, verstuurd op ${fmt.format(c.sentAt)}` : ', nog niet verstuurd'}
                  </td>
                </tr>
                <tr>
                  <td>Betaling</td>
                  <td>
                    {c.paidAt ? `betaald op ${fmt.format(c.paidAt)}` : c.paymentStatus} · referentie{' '}
                    {giftCardReference(c)}
                    {c.molliePaymentId && (
                      <>
                        {' · '}
                        <a href={payments().dashboardUrl(c.molliePaymentId)} target="_blank" rel="noopener noreferrer">
                          Open in Mollie
                        </a>
                      </>
                    )}
                  </td>
                </tr>
                {c.disabledAt && (
                  <tr>
                    <td>Uitgeschakeld</td>
                    <td>{fmt.format(c.disabledAt)}</td>
                  </tr>
                )}
              </tbody>
            </table>
            {c.code && (
              <p className="mb-0 mt-3">
                <a href={`/beheer/cadeaubonnen/${c.id}/pdf`} target="_blank">
                  Bekijk de PDF
                </a>
              </p>
            )}
          </section>

          <section className="blk overflow-x-auto">
            <h2 className="mb-2 text-lg">Logboek van het saldo</h2>
            {moves.length ? (
              <table className="tbl" data-testid="bon-logboek">
                <thead>
                  <tr>
                    <th>Tijdstip</th>
                    <th>Wat</th>
                    <th className="text-right">Bedrag</th>
                    <th>Uitleg</th>
                    <th>Wie</th>
                  </tr>
                </thead>
                <tbody>
                  {moves.map(({ move: m, orderNumber }) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{fmt.format(m.createdAt)}</td>
                      <td>{MOVES[m.type]}</td>
                      <td className="text-right tabular-nums">{formatEuro(m.amountCents)}</td>
                      <td>
                        {m.reason}
                        {m.orderId && orderNumber && (
                          <>
                            {' '}
                            <Link href={`/beheer/bestellingen/${m.orderId}`}>Open</Link>
                          </>
                        )}
                      </td>
                      <td>{m.actor.replace(/^beheer:/, '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted m-0">Nog niets: de bon is niet betaald.</p>
            )}
          </section>

          <section className="blk overflow-x-auto">
            <h2 className="mb-2 text-lg">Mails</h2>
            <ul className="m-0 grid list-none [overflow-wrap:anywhere] gap-1 p-0 text-[15px]" data-testid="bon-mails">
              {mails.map((m) => (
                <li key={m.id}>
                  {fmt.format(m.createdAt)} · {m.type} naar {m.recipient}: {m.status}
                  {m.error && ` (${m.error})`}
                </li>
              ))}
              {!mails.length && <li className="muted">Nog geen mails.</li>}
            </ul>
          </section>
        </div>

        {c.code && (
          <aside className="grid grid-cols-[minmax(0,1fr)] gap-5">
            {!c.disabledAt && (
              <section className="blk">
                <h2 className="mb-2 text-lg">Mail opnieuw versturen</h2>
                <AdminForm action={resendGiftCardMailAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <div className="fld m-0">
                    <label htmlFor="mailtype">Welke mail</label>
                    <select id="mailtype" name="type">
                      <option value="cadeaubon">
                        De bon, naar {c.sendTo === 'ontvanger' ? c.recipientEmail : c.buyerEmail}
                      </option>
                      {c.sendTo === 'ontvanger' && (
                        <option value="cadeaubon_gepland">De bevestiging, naar {c.buyerEmail}</option>
                      )}
                    </select>
                  </div>
                  <button className="btn btn-sm btn-alt">Nu versturen</button>
                </AdminForm>
                {!c.sentAt && c.sendTo === 'ontvanger' && (
                  <p className="muted mb-0 mt-2 text-[13px]">
                    Verstuur je de bon nu al, dan vertrekt hij op de geplande dag niet nog eens.
                  </p>
                )}
              </section>
            )}
            {c.sendTo === 'ontvanger' && (
              <section className="blk">
                <h2 className="mb-2 text-lg">Adres van de ontvanger</h2>
                <AdminForm action={setGiftCardRecipientAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <div className="fld m-0">
                    <label htmlFor="recipientEmail">E-mailadres</label>
                    <input
                      id="recipientEmail"
                      name="recipientEmail"
                      type="email"
                      required
                      defaultValue={c.recipientEmail ?? ''}
                    />
                  </div>
                  <button className="btn btn-sm btn-alt">Adres opslaan</button>
                </AdminForm>
              </section>
            )}
            <section className="blk">
              <h2 className="mb-2 text-lg">Saldo corrigeren</h2>
              <AdminForm action={correctGiftCardAction}>
                <input type="hidden" name="id" value={c.id} />
                <div className="fld m-0">
                  <label htmlFor="amount">Bedrag erbij of eraf (in euro)</label>
                  <input
                    id="amount"
                    name="amount"
                    required
                    maxLength={10}
                    placeholder="bv. 10 of -5,50"
                    autoComplete="off"
                  />
                </div>
                <div className="fld m-0">
                  <label htmlFor="reason">Reden (verplicht)</label>
                  <input id="reason" name="reason" required minLength={3} maxLength={300} />
                </div>
                <button className="btn btn-sm btn-alt">Saldo aanpassen</button>
              </AdminForm>
            </section>
            {!c.disabledAt && (
              <section className="blk">
                <h2 className="mb-2 text-lg">Uitschakelen</h2>
                <p className="muted mt-0 text-sm">
                  De bon werkt dan niet meer en vertrekt ook niet meer per mail. Een betaling die al loopt, gaat nog
                  door. Terugbetalen doe je in het Mollie-dashboard.
                </p>
                <AdminForm action={disableGiftCardAction} confirmText="Ja, schakel deze bon uit">
                  <input type="hidden" name="id" value={c.id} />
                  <button className="btn btn-sm btn-alt">Bon uitschakelen</button>
                </AdminForm>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

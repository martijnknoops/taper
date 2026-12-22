import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin/auth';
import { AdminForm } from '@/components/admin/AdminForm';
import { GiftCardPill } from '@/components/admin/GiftCardPill';
import { sendDueGiftCardsAction } from '@/app/beheer/actions';
import { formatDay } from '@/lib/gift-card';
import { listGiftCards } from '@/lib/gift-cards/admin';
import { formatEuro } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Beheer: cadeaubonnen', robots: { index: false } };

/** When the card went or goes out. */
function mailText(c: Awaited<ReturnType<typeof listGiftCards>>[number]): string {
  if (!c.code) return '';
  if (c.sentAt) return 'verstuurd';
  return c.sendOn ? `gepland op ${formatDay(c.sendOn)}` : 'nog niet verstuurd';
}

export default async function GiftCardsPage() {
  await requireAdmin();
  const rows = await listGiftCards();
  const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeZone: 'Europe/Brussels' });
  return (
    <div className="mx-auto grid max-w-[1300px] gap-5">
      <div>
        <h1 className="text-[32px]">Cadeaubonnen</h1>
        <p className="muted mb-0 mt-2 max-w-[75ch]">
          Klik op een bon voor het logboek, de PDF en de knoppen. Het minimum, het maximum en de geldigheid kies je bij{' '}
          <Link href="/beheer/instellingen">Instellingen</Link>.
        </p>
      </div>

      <section className="blk max-w-[640px]">
        <h2 className="mb-1 text-lg">Geplande mails</h2>
        <p className="muted mt-0 text-sm">
          Op de echte site vertrekken geplande bonnen elke dag vanzelf, in de voormiddag. Op een preview gebeurt dat
          niet: daar gebruik je deze knop. Elke bon vertrekt maar één keer, dus te vaak klikken kan geen kwaad.
        </p>
        <AdminForm action={sendDueGiftCardsAction}>
          <button className="btn btn-sm btn-alt w-fit">Geplande mails nu versturen</button>
        </AdminForm>
      </section>

      <div className="overflow-x-auto">
        <table className="tbl" data-testid="cadeaubonnen">
          <thead>
            <tr>
              <th>Code</th>
              <th>Status</th>
              <th className="text-right">Bedrag</th>
              <th className="text-right">Saldo</th>
              <th>Koper</th>
              <th>Ontvanger</th>
              <th>Gekocht op</th>
              <th>Geldig tot en met</th>
              <th>Mail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap">
                  <Link href={`/beheer/cadeaubonnen/${c.id}`}>
                    {c.code ? <span className="font-mono">{c.code}</span> : 'geen code'}
                  </Link>
                </td>
                <td>
                  <GiftCardPill card={c} />
                </td>
                <td className="text-right tabular-nums">{formatEuro(c.amountCents)}</td>
                <td className="text-right tabular-nums">{c.code ? formatEuro(c.balanceCents) : ''}</td>
                <td>
                  {c.buyerName}
                  <br />
                  <span className="muted text-sm">{c.buyerEmail}</span>
                </td>
                <td>
                  {c.recipientName}
                  {c.recipientEmail && (
                    <>
                      <br />
                      <span className="muted text-sm">{c.recipientEmail}</span>
                    </>
                  )}
                </td>
                <td className="whitespace-nowrap">{fmt.format(c.paidAt ?? c.createdAt)}</td>
                <td className="whitespace-nowrap">{c.expiresOn ? formatDay(c.expiresOn) : ''}</td>
                <td>{mailText(c)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={9} className="muted">
                  Nog geen cadeaubonnen.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

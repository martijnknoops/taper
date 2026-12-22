import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin/auth';
import { listEmails } from '@/lib/admin/queries';
import { EMAIL_TYPES } from '@/lib/email/send';
import { emailProvider } from '@/lib/integrations/email';

export const metadata: Metadata = { title: 'Beheer: uitgaande mails', robots: { index: false } };

export default async function MailsPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireAdmin();
  const { type } = await searchParams;
  const rows = await listEmails(EMAIL_TYPES.find((t) => t === type));
  const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Brussels' });
  const mock = emailProvider().mode === 'mock';
  return (
    <div className="mx-auto max-w-[1300px]">
      <h1 className="text-[32px]">Uitgaande mails</h1>
      {mock && (
        <p className="concept-mark mt-4" data-testid="mails-nepmodus">
          Nepmodus: geen enkele mail is echt verstuurd. Ze staan hieronder, met voorbeeldweergave (bewaard in de database, dus ook op
          een Vercel-preview).
        </p>
      )}
      <form className="mt-4 flex flex-wrap items-end gap-3">
        <div className="fld m-0">
          <label htmlFor="type">Type</label>
          <select id="type" name="type" defaultValue={type ?? ''}>
            <option value="">Alle types</option>
            {EMAIL_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <button className="btn btn-sm">Filter</button>
      </form>
      <div className="mt-5 overflow-x-auto">
        <table className="tbl" data-testid="mails">
          <thead>
            <tr>
              <th>Tijdstip</th>
              <th>Type</th>
              <th>Aan</th>
              <th>Onderwerp</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td className="whitespace-nowrap">{fmt.format(m.createdAt)}</td>
                <td>{m.type}</td>
                <td>{m.recipient}</td>
                <td>{m.subject}</td>
                <td>{m.status}</td>
                <td>
                  {m.hasPreview && <Link href={`/beheer/mails/${m.id}`}>Bekijk</Link>}
                  {m.giftCardId && (
                    <>
                      {' '}
                      · <Link href={`/beheer/cadeaubonnen/${m.giftCardId}`}>Cadeaubon</Link>
                    </>
                  )}
                  {m.orderId && (
                    <>
                      {' '}
                      · <Link href={`/beheer/bestellingen/${m.orderId}`}>Bestelling</Link>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

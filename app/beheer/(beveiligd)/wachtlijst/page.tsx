import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { listWaitlist } from '@/lib/admin/queries';

export const metadata: Metadata = { title: 'Beheer: wachtlijst', robots: { index: false } };

export default async function WaitlistPage() {
  await requireAdmin();
  const rows = await listWaitlist();
  const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' });
  const active = rows.filter((r) => r.confirmedAt && !r.unsubscribedAt).length;
  return (
    <div className="mx-auto max-w-[1300px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[32px]">Wachtlijst</h1>
        <a className="btn btn-alt btn-sm" href="/beheer/wachtlijst/export">
          Exporteer naar CSV
        </a>
      </div>
      <p className="muted mt-2">
        {rows.length} inschrijvingen, waarvan {active} bevestigd en niet afgemeld. Mail alleen naar bevestigde adressen.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="tbl" data-testid="wachtlijst">
          <thead>
            <tr>
              <th>E-mail</th>
              <th>Bron</th>
              <th>Ingeschreven</th>
              <th>Bevestigd</th>
              <th>Afgemeld</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.email}</td>
                <td>{r.source}</td>
                <td>{fmt.format(r.createdAt)}</td>
                <td>{r.confirmedAt ? fmt.format(r.confirmedAt) : '–'}</td>
                <td>{r.unsubscribedAt ? fmt.format(r.unsubscribedAt) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin/auth';
import { listOrders, statusCounts, type OrderFilter } from '@/lib/admin/queries';
import { ORDER_STATUSES, STATUS_LABELS } from '@/lib/orders/status';
import { formatEuro } from '@/lib/pricing';
import { StatusPill } from '@/components/admin/StatusPill';

export const metadata: Metadata = { title: 'Beheer: bestellingen', robots: { index: false } };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<OrderFilter> }) {
  await requireAdmin();
  const f = await searchParams;
  const [rows, counts] = await Promise.all([listOrders(f), statusCounts()]);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' });

  return (
    <div className="mx-auto max-w-[1300px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[32px]">Bestellingen</h1>
        <a className="btn btn-alt btn-sm" href={`/beheer/bestellingen/export${qs ? `?${qs}` : ''}`}>
          Exporteer naar CSV
        </a>
      </div>

      <ul className="mt-5 flex list-none flex-wrap gap-2 p-0" aria-label="Aantal per status" data-testid="aantallen">
        <li>
          <Link href="/beheer/bestellingen" className={`pill no-underline ${!f.status ? 'outline outline-2' : ''}`}>
            Alle: {Object.values(counts).reduce((a, b) => a + (b ?? 0), 0)}
          </Link>
        </li>
        {ORDER_STATUSES.filter((s) => counts[s]).map((s) => (
          <li key={s}>
            <Link href={`/beheer/bestellingen?status=${s}`} className={`pill no-underline ${f.status === s ? 'outline outline-2' : ''}`} data-status={s}>
              {STATUS_LABELS[s]}: {counts[s]}
            </Link>
          </li>
        ))}
      </ul>

      <form className="blk mt-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]" role="search">
        <div className="fld m-0">
          <label htmlFor="q">Zoeken</label>
          <input id="q" name="q" defaultValue={f.q} placeholder="Bestelnummer, naam of e-mail" />
        </div>
        <div className="fld m-0">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={f.status ?? ''}>
            <option value="">Alle statussen</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="fld m-0">
          <label htmlFor="from">Van</label>
          <input id="from" name="from" type="date" defaultValue={f.from} />
        </div>
        <div className="fld m-0">
          <label htmlFor="to">Tot en met</label>
          <input id="to" name="to" type="date" defaultValue={f.to} />
        </div>
        <button className="btn btn-sm">Filter</button>
      </form>

      <div className="mt-5 overflow-x-auto">
        <table className="tbl" data-testid="bestellingen">
          <thead>
            <tr>
              <th>Nummer</th>
              <th>Datum</th>
              <th>Klant</th>
              <th>Status</th>
              <th className="text-right">Totaal</th>
              <th>Cadeau</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={`/beheer/bestellingen/${o.id}`} className="font-semibold">
                    {o.number}
                  </Link>
                </td>
                <td className="whitespace-nowrap">{fmt.format(o.createdAt)}</td>
                <td>
                  {o.name}
                  <br />
                  <span className="muted text-[13px]">{o.email}</span>
                </td>
                <td>
                  <StatusPill status={o.status} />
                  {o.giftCardCode && <span className="pill mr-1">Cadeaubon</span>}
                  {o.discountCode && (
                    <div className="mt-1 text-[13px]">
                      <span className="pill">Kortingscode</span> {o.tester}
                    </div>
                  )}
                </td>
                <td className="text-right tabular-nums">{formatEuro(o.totalCents)}</td>
                <td>{o.isGift ? 'ja' : ''}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="muted">
                  Geen bestellingen gevonden.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { listContacts } from '@/lib/admin/queries';
import Link from 'next/link';
import { CONTACT_SUBJECTS } from '@/lib/contact/subjects';
import { markContactHandledAction } from '@/app/beheer/actions';

export const metadata: Metadata = { title: 'Beheer: contactaanvragen', robots: { index: false } };

export default async function ContactPage() {
  await requireAdmin();
  const rows = await listContacts();
  const fmt = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' });
  return (
    <div className="mx-auto max-w-[1300px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[32px]">Contactaanvragen</h1>
        <a className="btn btn-alt btn-sm" href="/beheer/contact/export">
          Exporteer naar CSV
        </a>
      </div>
      <p className="muted mt-2">Alle berichten van het contactformulier. De afzender krijgt vanzelf een kopie; antwoorden doe je zelf.</p>
      <div className="mt-4 grid gap-3" data-testid="contact">
        {rows.map((r) => (
          <article key={r.id} className="blk">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg">
                {CONTACT_SUBJECTS[r.subject]}{' '}
                <span className="muted text-sm font-normal">
                  · {r.name}
                  {r.organisation && `, ${r.organisation}`}
                </span>
              </h2>
              <span className="muted text-sm">{fmt.format(r.createdAt)}</span>
            </div>
            <p className="mb-2 mt-1">
              <a href={`mailto:${r.email}`}>{r.email}</a>
              {r.orderNumber && (
                <>
                  {' · '}Bestelnummer: <Link href={`/beheer/bestellingen?q=${encodeURIComponent(r.orderNumber)}`}>{r.orderNumber}</Link>
                </>
              )}
            </p>
            <p className="whitespace-pre-wrap">{r.message || '(geen bericht)'}</p>
            {r.handledAt ? (
              <p className="muted m-0 text-sm">Behandeld op {fmt.format(r.handledAt)}</p>
            ) : (
              <form action={markContactHandledAction}>
                <input type="hidden" name="id" value={r.id} />
                <button className="btn btn-sm btn-alt">Markeer als behandeld</button>
              </form>
            )}
          </article>
        ))}
        {!rows.length && <p className="muted">Nog geen aanvragen.</p>}
      </div>
    </div>
  );
}

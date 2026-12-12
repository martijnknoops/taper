import { NotAuthorizedError, assertAdmin } from '@/lib/admin/auth';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { csvResponse, toCsv } from '@/lib/admin/csv';
import { listWaitlist } from '@/lib/admin/queries';

export async function GET() {
  if (isEtalage()) return etalageNotFound();
  try {
    await assertAdmin();
  } catch (e) {
    if (e instanceof NotAuthorizedError) return new Response('Geen toegang', { status: 401 });
    throw e;
  }
  const rows = await listWaitlist();
  const csv = toCsv(
    ['e-mail', 'bron', 'ingeschreven', 'bevestigd', 'afgemeld', 'toestemmingstekst'],
    rows.map((r) => [r.email, r.source, r.createdAt.toISOString(), r.confirmedAt?.toISOString() ?? '', r.unsubscribedAt?.toISOString() ?? '', r.consentText]),
  );
  return csvResponse(`taper-wachtlijst-${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

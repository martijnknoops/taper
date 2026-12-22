import { NotAuthorizedError, assertAdmin } from '@/lib/admin/auth';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { csvResponse, toCsv } from '@/lib/admin/csv';
import { CONTACT_SUBJECTS } from '@/lib/contact/subjects';
import { listContacts } from '@/lib/admin/queries';

export async function GET() {
  if (isEtalage()) return etalageNotFound();
  try {
    await assertAdmin();
  } catch (e) {
    if (e instanceof NotAuthorizedError) return new Response('Geen toegang', { status: 401 });
    throw e;
  }
  const rows = await listContacts();
  const csv = toCsv(
    ['datum', 'onderwerp', 'voornaam', 'familienaam', 'wedstrijd of club', 'bestelnummer', 'e-mail', 'bericht', 'behandeld'],
    rows.map((r) => [r.createdAt.toISOString(), CONTACT_SUBJECTS[r.subject], r.firstName, r.lastName, r.organisation, r.orderNumber, r.email, r.message, r.handledAt?.toISOString() ?? '']),
  );
  return csvResponse(`taper-contact-${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

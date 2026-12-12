import { env } from '@/lib/env';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { getMockPaymentRow, setMockPaymentStatus } from '@/lib/integrations/payments/mock';

/**
 * Choice on the fake Mollie page. A plain form POST answered with a 303, so the browser comes back to the shop with a
 * full page load, exactly like after the real Mollie checkout (and not with a client-side navigation).
 * Like the real Mollie: sets the payment status, calls our webhook with only the id, then sends the customer back.
 * Only exists while payments run in mock mode (no Mollie key).
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  if (env().modes.payments !== 'mock') return new Response('Niet gevonden', { status: 404 });
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(req.url).host) return new Response('Verboden', { status: 403 });
  const form = await req.formData();
  const id = String(form.get('id') ?? '');
  const choice = String(form.get('keuze') ?? '');
  const row = await getMockPaymentRow(id);
  if (!row) return new Response('Niet gevonden', { status: 404 });
  if (choice === 'paid' || choice === 'failed' || choice === 'expired' || choice === 'canceled') {
    await setMockPaymentStatus(id, choice);
    if (row.webhookUrl) {
      try {
        await fetch(row.webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ id }) });
      } catch (e) {
        console.error('[nep-mollie] webhook niet bereikbaar', e instanceof Error ? e.message : e);
      }
    }
  }
  return new Response(null, { status: 303, headers: { Location: row.redirectUrl } });
}

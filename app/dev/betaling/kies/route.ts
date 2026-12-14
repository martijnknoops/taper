import { after } from 'next/server';
import { env } from '@/lib/env';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { getMockPaymentRow, setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';

/**
 * Choice on the fake Mollie page. A plain form POST answered with a 303, so the browser comes back to the shop with a
 * full page load, exactly like after the real Mollie checkout (and not with a client-side navigation).
 * Like the real Mollie: sets the payment status, calls our webhook with only the id, then sends the customer back.
 * Only exists while fake payments are allowed (env().mockCheckoutAllowed: mock payments, never on Vercel production).
 *
 * Phase 12: on a Vercel preview the webhook call can be stopped by Vercel Authentication when no bypass secret is set
 * (lib/webhooks.ts). Then we process the payment directly, with exactly the same (idempotent) code the webhook runs.
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  if (!env().mockCheckoutAllowed) return new Response('Niet gevonden', { status: 404 });
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(req.url).host) return new Response('Verboden', { status: 403 });
  const form = await req.formData();
  const id = String(form.get('id') ?? '');
  const choice = String(form.get('keuze') ?? '');
  const row = await getMockPaymentRow(id);
  if (!row) return new Response('Niet gevonden', { status: 404 });
  if (choice === 'paid' || choice === 'failed' || choice === 'expired' || choice === 'canceled') {
    await setMockPaymentStatus(id, choice);
    let delivered = false;
    if (row.webhookUrl) {
      try {
        const res = await fetch(row.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ id }),
          redirect: 'manual',
        });
        delivered = res.status === 200;
        if (!delivered) console.warn(`[nep-mollie] webhook gaf ${res.status}; de betaling wordt rechtstreeks verwerkt`);
      } catch (e) {
        console.error('[nep-mollie] webhook niet bereikbaar; de betaling wordt rechtstreeks verwerkt', e instanceof Error ? e.message : e);
      }
    }
    if (!delivered) {
      const res = await processMolliePayment(id);
      if (res.outcome === 'verwerkt' && res.orderId) {
        const orderId = res.orderId;
        after(() => runAfterPaid(orderId));
      }
    }
  }
  return new Response(null, { status: 303, headers: { Location: row.redirectUrl } });
}

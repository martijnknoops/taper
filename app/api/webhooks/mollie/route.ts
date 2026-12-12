import { after } from 'next/server';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { processMolliePayment } from '@/lib/orders/payments';
import { runAfterPaid } from '@/lib/orders/pipeline';

/**
 * Mollie webhook. Mollie POSTs `id=tr_...` (form-encoded) and nothing else.
 * Always answers 200, also for unknown ids (Mollie docs). Only on an unexpected internal error (e.g. database down)
 * we answer 500, so that Mollie retries later.
 * Docs: https://docs.mollie.com/reference/webhooks
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  let id = '';
  try {
    const form = await req.formData();
    id = String(form.get('id') ?? '');
  } catch {
    return new Response('', { status: 200 });
  }
  try {
    const res = await processMolliePayment(id);
    if (res.outcome === 'verwerkt' && res.orderId) {
      const orderId = res.orderId;
      // Print file + draft order after the response; best effort, can be redone from /beheer.
      after(() => runAfterPaid(orderId));
    }
    return new Response('', { status: 200 });
  } catch (e) {
    console.error('[mollie-webhook] interne fout', e instanceof Error ? e.message : e);
    return new Response('', { status: 500 });
  }
}

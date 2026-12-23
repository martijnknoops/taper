import { env } from '@/lib/env';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { safeEqual } from '@/lib/security/tokens';
import { handlePrinterWebhook } from '@/lib/print/service';

/**
 * Gelato webhook (order status updates).
 * Security: Gelato lets you add an authorization token as HTTP header or query parameter when you create the webhook
 * (support.gelato.com, "How do I configure notifications (webhooks)"). We accept the value of GELATO_WEBHOOK_SECRET as
 * header `X-Taper-Token` or query parameter `token`. Outside mock mode the secret is required.
 * On top of that we never trust the payload: it only tells us WHICH order to check; the status is fetched from the API.
 * Never retried by us; always 200 unless the token is wrong.
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  const e = env();
  const secret = e.GELATO_WEBHOOK_SECRET;
  if (e.modes.print !== 'mock' || e.printModes.gelato !== 'mock' || secret) {
    const given = req.headers.get('x-taper-token') ?? new URL(req.url).searchParams.get('token') ?? '';
    if (!secret || !safeEqual(given, secret)) return new Response('', { status: 401 });
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return new Response('', { status: 200 });
  }
  const id = String(body.orderId ?? body.id ?? '');
  try {
    await handlePrinterWebhook(id);
  } catch (err) {
    console.error('[gelato-webhook]', err instanceof Error ? err.message : err);
  }
  return new Response('', { status: 200 });
}

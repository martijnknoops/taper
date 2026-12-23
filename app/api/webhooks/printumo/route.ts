import { createHmac } from 'node:crypto';
import { env } from '@/lib/env';
import { checkPrintumoOrders, handlePrinterWebhook } from '@/lib/print/service';
import { safeEqual } from '@/lib/security/tokens';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';

/**
 * Printumo webhook. The URL goes with every real order (`webhook_url`, lib/webhooks.ts); there is no setting at Printumo.
 * Topics (header `X-Printumo-Topic`): api_image_order/completed, /failed and /shipped (once per parcel). We treat them all
 * the same: fetch the status. That is harmless when repeated, so the topic is not read.
 * Security: `X-Printumo-Signature` is the HMAC-SHA256 of the RAW body with the API key as key, in hex. Anything else is a
 * 401, also when Printumo is not connected here (no key, or a wrong sandbox setting: lib/env.ts).
 * We never trust the payload: it only tells us WHICH order to check, the status is fetched from the API. Printumo tries
 * once, so the daily task (app/api/cron/printumo) covers what is missed.
 * Source: https://printumo.com/api-docs, as summarised in docs/opdrachten/printumo-vervolg-2026-12-22.md and
 * docs/opdrachten/printumo-webhook-url-2026-12-23.md (the page itself is not reachable from this container).
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  const e = env();
  const raw = Buffer.from(await req.arrayBuffer());
  const given = (req.headers.get('x-printumo-signature') ?? '').trim().toLowerCase();
  if (e.printModes.printumo === 'mock' || !e.PRINTUMO_API_KEY) return new Response('', { status: 401 });
  if (!safeEqual(given, createHmac('sha256', e.PRINTUMO_API_KEY).update(raw).digest('hex'))) return new Response('', { status: 401 });
  try {
    let known = false;
    for (const id of orderIds(raw.toString('utf8'))) if ((await handlePrinterWebhook(id, 'printumo')) === 'verwerkt') known = true;
    // A genuine message about an order we do not recognise by its id: check all open orders instead of missing it.
    if (!known) await checkPrintumoOrders('printumo-webhook');
  } catch (err) {
    console.error('[printumo-webhook]', err instanceof Error ? err.message : err);
  }
  return new Response('', { status: 200 });
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * ASSUMPTION: which field holds our order is not in the summaries we have (checked again 23 December 2026). The names are those of the API answers
 * (`data.order_id` = the order, `data.id` = the order or the image order), at the top level and one level down.
 * The order id goes first. Check with the first real webhook (docs/lancering.md).
 */
function orderIds(body: string): string[] {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return [];
  }
  if (!isObject(json)) return [];
  const found = [json, ...Object.values(json).filter(isObject)];
  const ids = [...found.map((o) => o.order_id), ...found.map((o) => o.id)];
  return [...new Set(ids.filter((v) => typeof v === 'string' || typeof v === 'number').map(String))];
}

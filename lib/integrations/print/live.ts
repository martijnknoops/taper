import { buildDraftOrderBody, buildQuoteBody, CONFIRM_BODY, GELATO_BASE_URL } from './gelato-body';
import type { PrintCall, PrintProvider, QuoteInput } from './types';

/**
 * Gelato Order API v4 over HTTPS with header X-API-KEY.
 * Docs: https://dashboard.gelato.com/docs/orders/v4/ (create, quote, patch/update draft, get)
 * Rules (CLAUDE.md): never retry automatically. A time-out or 5xx is reported as `uncertain`,
 * the caller sets the order to drukker_onzeker and sends an internal mail.
 */
const TIMEOUT_MS = 20_000;

export function createGelatoPrint(apiKey: string, mode: 'draft' | 'live'): PrintProvider {
  async function call(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<PrintCall> {
    const request = { method, url: `${GELATO_BASE_URL}${path}`, body: body ?? null };
    try {
      const res = await fetch(request.url, {
        method,
        headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      let json: Record<string, unknown> | null = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text.slice(0, 2000) };
      }
      const ok = res.ok;
      return {
        ok,
        request,
        response: { status: res.status, body: json },
        externalId: typeof json?.id === 'string' ? json.id : null,
        status: typeof json?.fulfillmentStatus === 'string' ? json.fulfillmentStatus : ok ? 'ok' : 'fout',
        trackingUrl: extractTracking(json),
        error: ok ? null : `HTTP ${res.status}`,
        uncertain: res.status >= 500,
      };
    } catch (e) {
      return {
        ok: false,
        request,
        response: null,
        externalId: null,
        status: 'onzeker',
        trackingUrl: null,
        error: e instanceof Error ? e.message : String(e),
        uncertain: true,
      };
    }
  }

  function refuseTodo(input: QuoteInput): PrintCall | null {
    const missing = input.items.filter((i) => !i.productUid).map((i) => i.productKey);
    if (!missing.length) return null;
    return {
      ok: false,
      request: null,
      response: null,
      externalId: null,
      status: 'geweigerd',
      trackingUrl: null,
      error: `Product-UID nog TODO voor: ${missing.join(', ')} (lib/integrations/print/products.ts)`,
      uncertain: false,
    };
  }

  return {
    partner: 'gelato',
    mode,
    async quote(input, timeoutMs) {
      return refuseTodo(input) ?? call('POST', '/v4/orders:quote', buildQuoteBody(input), timeoutMs);
    },
    async createDraft(input) {
      return refuseTodo(input) ?? call('POST', '/v4/orders', buildDraftOrderBody(input));
    },
    async confirmDraft(externalId) {
      if (mode !== 'live') throw new Error('Bevestigen kan alleen met PRINT_MODE=live');
      return call('PATCH', `/v4/orders/${encodeURIComponent(externalId)}`, CONFIRM_BODY);
    },
    async getStatus(externalId) {
      return call('GET', `/v4/orders/${encodeURIComponent(externalId)}`);
    },
  };
}

function extractTracking(json: Record<string, unknown> | null): string | null {
  // Gelato returns shipment info per item/fulfillment; we take the first tracking URL we find.
  const seen = JSON.stringify(json ?? {});
  const m = seen.match(/"trackingUrl"\s*:\s*"([^"]+)"/);
  return m ? m[1]! : null;
}

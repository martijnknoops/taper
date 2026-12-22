import { randomBytes } from 'node:crypto';
import { buildPrintumoOrderBody, PRINTUMO_BASE_URL, PRINTUMO_SANDBOX_PREFIX, printumoRefusal } from './printumo-body';
import type { PrintCall, PrintProvider } from './types';

/**
 * Printumo API v1 over HTTPS with header Authorization: Bearer.
 * Docs: https://printumo.com/api-docs (see printumo-body.ts)
 *
 * Printumo has NO drafts: with an ordinary key every order is real and is paid automatically when auto-pay is on. The
 * documentation we have names no way to ask whether a key is a sandbox key, so the order id is the check afterwards:
 * - outside production PRINTUMO_SANDBOX=true is required (lib/env.ts) and an id without `sandbox-` is an alarm;
 * - on production an id with `sandbox-` is refused: nothing is printed, so the key is the wrong one.
 * Rules (CLAUDE.md): never retry automatically. A time-out or 5xx is `uncertain`.
 */
const TIMEOUT_MS = 20_000;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const idOf = (v: unknown): string | null => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null);

const NO_CONFIRM = 'Printumo kent geen conceptorders: er is niets om te bevestigen.';
const SANDBOX_ON_PRODUCTION = 'PRINTUMO_API_KEY op productie is een sandbox-sleutel';

export function createPrintumoPrint(apiKey: string, mode: 'draft' | 'live' = 'draft', production = false): PrintProvider {
  /** Some network errors quote the header they choke on, so the key is removed from everything we keep. */
  const redact = (s: string) => s.replaceAll(apiKey, '***');

  async function call(method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<PrintCall & { data: Json | null }> {
    const request = { method, url: `${PRINTUMO_BASE_URL}${path}`, body: body ?? null };
    const base = { request, externalId: null, trackingUrl: null, data: null };
    try {
      const res = await fetch(request.url, {
        method,
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = redact(await res.text());
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text.slice(0, 2000) };
      }
      const answer = isObject(json) ? json : {};
      const response = { status: res.status, body: json };
      if (res.ok && answer.success === true) return { ...base, ok: true, response, status: 'ok', error: null, uncertain: false, data: isObject(answer.data) ? answer.data : null };
      const detail = typeof answer.error === 'string' ? `: ${answer.error}` : '';
      // A 2xx that does not clearly say yes or no: we cannot know what Printumo did with it.
      const unclear = res.ok && answer.success !== false;
      return { ...base, ok: false, response, status: 'fout', error: unclear ? `Onverwacht antwoord (HTTP ${res.status})` : `HTTP ${res.status}${detail}`, uncertain: res.status >= 500 || unclear };
    } catch (e) {
      return { ...base, ok: false, response: null, status: 'onzeker', error: redact(e instanceof Error ? e.message : String(e)), uncertain: true };
    }
  }

  const strip = (r: PrintCall & { data: Json | null }): PrintCall => {
    const { data, ...rest } = r;
    void data; // already in `response`
    return rest;
  };

  return {
    partner: 'printumo',
    mode,
    /** Printumo has no quote. The shipping profiles are only kept in the log, for the shipping cost. */
    async quote(input, timeoutMs) {
      return printumoRefusal(input) ?? strip(await call('GET', '/shipping_profiles', undefined, timeoutMs));
    },
    /** Not a draft: this places the order. Called by the confirm button only (lib/print/service.ts). */
    async createDraft(input) {
      const refusal = printumoRefusal(input);
      if (refusal) return refusal;
      const r = await call('POST', '/api_image_orders', buildPrintumoOrderBody(input));
      if (!r.ok) return strip(r);
      const externalId = idOf(r.data?.api_image_order_id);
      // Accepted, but without an id: never offer to send it again as if nothing happened.
      if (!externalId) return { ...strip(r), ok: false, status: 'onzeker', error: 'Printumo aanvaardde de order maar gaf geen order-id', uncertain: true };
      const sandbox = externalId.startsWith(PRINTUMO_SANDBOX_PREFIX);
      // Certain, not uncertain: a sandbox order is never printed. Without externalId, so it never counts as sent.
      if (production && sandbox)
        return { ...strip(r), ok: false, status: 'geweigerd', error: `${SANDBOX_ON_PRODUCTION} (order ${externalId}). Er wordt niets gedrukt. Zet de productiesleutel in Vercel, deploy opnieuw en bevestig daarna nog eens`, uncertain: false };
      if (!production && !sandbox)
        return {
          ...strip(r),
          ok: false,
          externalId,
          status: 'geen sandbox',
          error: `OPGELET: order ${externalId} begint niet met "${PRINTUMO_SANDBOX_PREFIX}". Dit is misschien een echte order: annuleer hem bij Printumo en gebruik een sandbox-sleutel`,
          uncertain: true,
        };
      return { ...strip(r), externalId, status: 'aanvaard', warnings: warningsOf(r) };
    },
    async confirmDraft() {
      throw new Error(NO_CONFIRM);
    },
    async getStatus(externalId) {
      if (production && externalId.startsWith(PRINTUMO_SANDBOX_PREFIX))
        return { ok: false, request: null, response: null, externalId, status: 'geweigerd', trackingUrl: null, error: `Order ${externalId} is een sandbox-order: die telt niet op productie`, uncertain: false };
      const image = await call('GET', `/api_image_orders/${encodeURIComponent(externalId)}`);
      if (!image.ok) return strip(image);
      const imageStatus = typeof image.data?.status === 'string' ? image.data.status : 'onbekend';
      const orderId = idOf(image.data?.order_id);
      if (!orderId) return { ...strip(image), externalId, status: imageStatus };
      // TODO: path and field names of the order itself are not in the assignment; check them with the first sandbox order.
      const order = await call('GET', `/orders/${encodeURIComponent(orderId)}`);
      return {
        ...strip(order),
        externalId,
        request: [image.request, order.request],
        response: { imageOrder: image.response, order: order.response },
        status: order.ok ? (typeof order.data?.status === 'string' ? order.data.status : 'onbekend') : order.status,
        trackingUrl: trackingOf(order.data),
      };
    },
  };
}

function warningsOf(r: PrintCall & { data: Json | null }): string[] {
  const body = (r.response as { body?: unknown } | null)?.body;
  const found = r.data?.warnings ?? (isObject(body) ? body.warnings : null);
  if (!Array.isArray(found)) return [];
  return found.map((w) => (typeof w === 'string' ? w : JSON.stringify(w)));
}

/** The first tracking link. Only http(s): it ends up as a link in the customer's mail. */
function trackingOf(order: Json | null): string | null {
  const list = Array.isArray(order?.fulfillments) ? order.fulfillments : [];
  for (const f of list) if (isObject(f) && typeof f.tracking_url === 'string' && /^https?:\/\//i.test(f.tracking_url)) return f.tracking_url;
  return null;
}

/** Dry-run: the complete Printumo request, as if it were sent. Nothing leaves the machine. */
function dry(method: string, path: string, body: unknown, data: Json, status: string, externalId: string | null): PrintCall {
  return {
    ok: true,
    request: { method, url: `${PRINTUMO_BASE_URL}${path}`, body, dryRun: true },
    response: { dryRun: true, body: { success: true, data } },
    externalId,
    status,
    trackingUrl: null,
    error: null,
    uncertain: false,
  };
}

export const mockPrintumoProvider: PrintProvider = {
  partner: 'printumo',
  mode: 'mock',
  async quote(input) {
    return printumoRefusal(input) ?? dry('GET', '/shipping_profiles', null, { note: 'Dry-run: geen echte verzendkosten' }, 'ok', null);
  },
  async createDraft(input) {
    const refusal = printumoRefusal(input);
    if (refusal) return refusal;
    const id = `${PRINTUMO_SANDBOX_PREFIX}dryrun-${randomBytes(6).toString('hex')}`;
    return dry('POST', '/api_image_orders', buildPrintumoOrderBody(input), { api_image_order_id: id }, 'aanvaard', id);
  },
  async confirmDraft() {
    throw new Error(NO_CONFIRM);
  },
  async getStatus(externalId) {
    return dry('GET', `/api_image_orders/${externalId}`, null, { status: 'pending' }, 'pending', externalId);
  },
};

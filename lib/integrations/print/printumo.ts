import { randomBytes } from 'node:crypto';
import { printumoWebhookUrl } from '@/lib/webhooks';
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
 *
 * Two ids (real answer to a sandbox order, 23 December 2026: HTTP 202 with
 * {"data":{"id":1488,"status":"completed","order_id":"sandbox-...","image_url":...,"error_message":null},"message":...,"success":true}):
 * - `data.order_id` is the order: our externalId;
 * - `data.id` is the image order (the request), for GET /api_image_orders/{id}. It stays in the logged answer.
 * Rules (CLAUDE.md): never retry automatically. A time-out or 5xx is `uncertain`.
 */
const TIMEOUT_MS = 20_000;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const idOf = (v: unknown): string | null => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null);

/** The image order id in a logged answer to POST /api_image_orders (print_jobs.response). */
export function imageOrderIdOf(response: unknown): string | null {
  const body = isObject(response) ? response.body : null;
  return isObject(body) && isObject(body.data) ? idOf(body.data.id) : null;
}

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

  /** Why this order id may not be used here, or null. */
  function idProblem(orderId: string): Pick<PrintCall, 'externalId' | 'status' | 'error' | 'uncertain'> | null {
    const sandbox = orderId.startsWith(PRINTUMO_SANDBOX_PREFIX);
    // Certain, not uncertain: a sandbox order is never printed. Without externalId, so it never counts as sent.
    if (production && sandbox)
      return { externalId: null, status: 'geweigerd', error: `${SANDBOX_ON_PRODUCTION} (order ${orderId}). Er wordt niets gedrukt. Zet de productiesleutel in Vercel, deploy opnieuw en bevestig daarna nog eens`, uncertain: false };
    if (!production && !sandbox)
      return {
        externalId: orderId,
        status: 'geen sandbox',
        error: `OPGELET: order ${orderId} begint niet met "${PRINTUMO_SANDBOX_PREFIX}". Dit is misschien een echte order: annuleer hem bij Printumo en gebruik een sandbox-sleutel`,
        uncertain: true,
      };
    return null;
  }

  /**
   * Looks for orders in GET /orders, newest first, until all are found, the list ends or LIST_PAGES pages are read.
   * Only the order itself is kept for the log, never the list: that holds the data of other customers.
   */
  async function searchList(ids: string[]): Promise<{ found: Map<string, PrintCall>; error: string | null; pages: number }> {
    const found = new Map<string, PrintCall>();
    const wanted = new Set(ids);
    let pages = 0;
    while (found.size < wanted.size && pages < LIST_PAGES) {
      const r = await call('GET', listPath(++pages));
      if (!r.ok) return { found, error: r.error, pages };
      const { status, body } = r.response as { status: number; body: Json };
      if (!Array.isArray(body.data)) return { found, error: 'Onverwacht antwoord', pages };
      // Not "fewer than per_page": Printumo may use a lower maximum than we ask for.
      if (!body.data.length) break;
      for (const order of body.data.filter(isObject)) {
        const id = idOf(order.id);
        if (id && wanted.has(id) && !found.has(id)) found.set(id, { ...strip(r), externalId: id, response: { status, page: pages, order }, ...orderStatus(order) });
      }
    }
    return { found, error: null, pages };
  }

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
      const r = await call('POST', '/api_image_orders', buildPrintumoOrderBody(input, printumoWebhookUrl()));
      if (!r.ok) return strip(r);
      const externalId = idOf(r.data?.order_id);
      // Accepted, but without an order id: never offer to send it again as if nothing happened. With the image order id,
      // "Status ophalen" finds the order later (lib/print/service.ts).
      if (!externalId) {
        const imageOrderId = idOf(r.data?.id);
        const error = imageOrderId
          ? `Printumo aanvaardde de order (aanvraag ${imageOrderId}) maar gaf nog geen order-id. Klik straks op "Status ophalen bij drukker"`
          : 'Printumo aanvaardde de order maar gaf geen order-id';
        return { ...strip(r), ok: false, status: 'onzeker', error, uncertain: true };
      }
      const problem = idProblem(externalId);
      if (problem) return { ...strip(r), ok: false, ...problem };
      return { ...strip(r), externalId, status: 'aanvaard', warnings: warningsOf(r) };
    },
    async confirmDraft() {
      throw new Error(NO_CONFIRM);
    },
    async findOrder(imageOrderId) {
      const r = await call('GET', `/api_image_orders/${encodeURIComponent(imageOrderId)}`);
      if (!r.ok) return strip(r);
      const orderId = idOf(r.data?.order_id);
      const status = statusOf(r.data);
      if (!orderId) {
        const detail = typeof r.data?.error_message === 'string' && r.data.error_message ? `: ${r.data.error_message}` : '';
        return { ...strip(r), ok: false, status, error: `Aanvraag ${imageOrderId} heeft (nog) geen order-id. Printumo meldt "${status}"${detail}` };
      }
      const problem = idProblem(orderId);
      return problem ? { ...strip(r), ok: false, ...problem } : { ...strip(r), externalId: orderId, status };
    },
    async getStatus(externalId, opts) {
      if (production && externalId.startsWith(PRINTUMO_SANDBOX_PREFIX))
        return { ok: false, request: null, response: null, externalId, status: 'geweigerd', trackingUrl: null, error: `Order ${externalId} is een sandbox-order: die telt niet op productie`, uncertain: false };
      const path = `/orders/${encodeURIComponent(externalId)}`;
      const direct = await call('GET', path);
      if (direct.ok) return { ...strip(direct), externalId, ...orderStatus(direct.data) };
      // Sandbox orders are only in the list: their own address gives a 404 (tested by Martijn, 23 December 2026).
      if ((direct.response as { status?: number } | null)?.status !== 404 || opts?.listChecked) return { ...strip(direct), externalId };
      const { found, error, pages } = await searchList([externalId]);
      const hit = found.get(externalId);
      if (hit) return { ...hit, request: [direct.request, hit.request] };
      return {
        ...strip(direct),
        externalId,
        request: [direct.request, { method: 'GET', url: listUrl(1), pages }],
        error: error ? `Orderlijst van Printumo niet gelezen: ${error}` : `Order ${externalId} niet gevonden bij Printumo: niet op zijn eigen adres (404) en niet in de lijst met de nieuwste orders (${pages} ${pages === 1 ? 'pagina' : "pagina's"} bekeken)`,
      };
    },
    async getStatuses(externalIds) {
      const { found, error } = await searchList(externalIds.filter((id) => !(production && id.startsWith(PRINTUMO_SANDBOX_PREFIX))));
      return { found, error };
    },
  };
}

const LIST_PAGES = 4;
const LIST_PER_PAGE = 250;
const listPath = (page: number) => `/orders?page=${page}&per_page=${LIST_PER_PAGE}`;
const listUrl = (page: number) => `${PRINTUMO_BASE_URL}${listPath(page)}`;

const statusOf = (data: Json | null): string => (typeof data?.status === 'string' ? data.status : 'onbekend');
/** An order has the same fields on its own address and in the list. */
const orderStatus = (order: Json | null) => ({ status: statusOf(order), trackingUrl: trackingOf(order) });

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
    return dry('POST', '/api_image_orders', buildPrintumoOrderBody(input, printumoWebhookUrl()), { id: randomBytes(3).readUIntBE(0, 3), status: 'completed', order_id: id, error_message: null }, 'aanvaard', id);
  },
  async confirmDraft() {
    throw new Error(NO_CONFIRM);
  },
  async getStatus(externalId) {
    return dry('GET', `/orders/${externalId}`, null, { status: 'pending' }, 'pending', externalId);
  },
};

import type { Address } from '@/db/schema';
import { additionText, streetLine } from '@/lib/orders/address';
import type { PrintOrderInput, QuoteInput } from './types';

/**
 * Builds Gelato Order API v4 bodies. Pure functions: the mock dry-run and the live client send the same thing.
 *
 * Sources: STAPPENPLAN.md (endpoints, orderType draft, orderReferenceId) and the Gelato API reference
 * https://dashboard.gelato.com/docs/orders/v4/create/ .
 * TODO(fase 8): that reference is behind a Cloudflare check that blocks this container, so the exact field
 * names below must be verified against it (and with a draft order in the dashboard) before going live.
 */
export const GELATO_BASE_URL = 'https://order.gelatoapis.com';

/**
 * Street, number and box on addressLine1 ("Kerkstraat 12 bus 3"). Only when that is longer than 35 characters, the limit in
 * Gelato's older v3 reference (https://developers.gelato.com/docs/orders/v3/shipping-address-update/), the box moves to
 * addressLine2. TODO: the v4 reference is not readable from this container; check a long address in a draft order.
 */
const MAX_ADDRESS_LINE = 35;

function addressLines(a: Address): { addressLine1: string; addressLine2?: string } {
  const line = streetLine(a);
  const box = additionText(a);
  if (line.length <= MAX_ADDRESS_LINE || !box) return { addressLine1: line };
  return { addressLine1: streetLine({ ...a, addition: '' }), addressLine2: box };
}

function recipient(input: QuoteInput) {
  const a = input.shippingAddress;
  return {
    firstName: a.firstName,
    lastName: a.lastName,
    ...addressLines(a),
    city: a.city,
    postCode: a.postalCode,
    country: a.country,
    email: input.email,
    ...(input.phone ? { phone: input.phone } : {}),
  };
}

export function buildDraftOrderBody(input: PrintOrderInput) {
  return {
    orderType: 'draft' as const,
    orderReferenceId: input.orderNumber,
    customerReferenceId: input.orderId,
    currency: 'EUR',
    items: input.items.map((i) => ({
      itemReferenceId: i.itemReferenceId,
      productUid: i.productUid ?? `TODO:${i.productKey}`,
      files: [{ type: 'default', url: i.fileUrl }],
      quantity: i.quantity,
    })),
    ...(input.shipmentMethodUid ? { shipmentMethodUid: input.shipmentMethodUid } : {}),
    shippingAddress: recipient(input),
  };
}

export function buildQuoteBody(input: QuoteInput) {
  return {
    orderReferenceId: input.orderNumber,
    customerReferenceId: input.orderId,
    currency: 'EUR',
    recipient: recipient(input),
    products: input.items.map((i) => ({
      itemReferenceId: i.itemReferenceId,
      productUid: i.productUid ?? `TODO:${i.productKey}`,
      files: [{ type: 'default', url: i.fileUrl }],
      quantity: i.quantity,
    })),
  };
}

export const CONFIRM_BODY = { orderType: 'order' as const };

export interface ShipmentMethod {
  uid: string;
  name: string;
  /** "normal", "standard" or "express" */
  type: string;
  price: number | null;
  currency: string;
  minDeliveryDays: number | null;
  maxDeliveryDays: number | null;
  /** YYYY-MM-DD */
  minDeliveryDate: string | null;
  maxDeliveryDate: string | null;
}

/**
 * The shipping methods in a quote response (PrintCall.response = { status, body }). We order one product, so there is one
 * quote; the first one with shipping methods counts. Anything unexpected becomes null, never a guess.
 * Docs: https://dashboard.gelato.com/docs/orders/v4/quote/
 */
export function quoteMethods(response: unknown): ShipmentMethod[] {
  const body = (response as { body?: { quotes?: unknown } } | null)?.body;
  const quotes = Array.isArray(body?.quotes) ? (body.quotes as ({ shipmentMethods?: unknown } | null)[]) : [];
  const list = quotes.map((q) => q?.shipmentMethods).find((m): m is Record<string, unknown>[] => Array.isArray(m) && m.length > 0) ?? [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)) ? v.slice(0, 10) : null);
  return list
    .filter((m) => typeof m?.shipmentMethodUid === 'string' && m.shipmentMethodUid !== '')
    .map((m) => {
      const from = day(m.minDeliveryDate);
      const to = day(m.maxDeliveryDate);
      const validDates = from !== null && to !== null && from <= to;
      return {
        uid: m.shipmentMethodUid as string,
        name: String(m.name ?? ''),
        type: String(m.type ?? ''),
        price: num(m.price),
        currency: String(m.currency ?? ''),
        minDeliveryDays: num(m.minDeliveryDays),
        maxDeliveryDays: num(m.maxDeliveryDays),
        minDeliveryDate: validDates ? from : null,
        maxDeliveryDate: validDates ? to : null,
      };
    });
}

/** The shipping method Taper uses: the cheapest one, which is also what Gelato takes by default (docs/beslissingen.md). */
export function cheapestMethod(methods: ShipmentMethod[]): ShipmentMethod | null {
  return methods.filter((m) => m.price !== null).sort((a, b) => a.price! - b.price!)[0] ?? null;
}

/** Gelato fulfillment status → our order status (null = no change). */
export function mapGelatoStatus(s: string | undefined | null):
  | 'bij_drukker_concept'
  | 'in_productie'
  | 'verzonden'
  | 'geleverd'
  | 'drukker_onzeker'
  | null {
  switch ((s ?? '').toLowerCase()) {
    case 'draft':
      return 'bij_drukker_concept';
    // Statuses from support.gelato.com "What is the typical flow of an order and its possible statuses".
    case 'created':
    case 'digitizing':
    case 'uploading':
    case 'passed':
    case 'in_production':
    case 'printed':
      return 'in_productie';
    case 'shipped':
    case 'in_transit':
      return 'verzonden';
    case 'delivered':
      return 'geleverd';
    case 'failed':
    case 'returned':
    case 'canceled':
    case 'cancelled':
    case 'not_connected':
    case 'on_hold':
      return 'drukker_onzeker';
    default:
      return null;
  }
}

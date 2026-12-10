import type { PrintOrderInput } from './types';

/**
 * Builds Gelato Order API v4 bodies. Pure functions: the mock dry-run and the live client send the same thing.
 *
 * Sources: STAPPENPLAN.md (endpoints, orderType draft, orderReferenceId) and the Gelato API reference
 * https://dashboard.gelato.com/docs/orders/v4/create/ .
 * TODO(fase 8): that reference is behind a Cloudflare check that blocks this container, so the exact field
 * names below must be verified against it (and with a draft order in the dashboard) before going live.
 */
export const GELATO_BASE_URL = 'https://order.gelatoapis.com';

function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0] ?? '', lastName: parts[0] ?? '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1]! };
}

function recipient(input: PrintOrderInput) {
  const a = input.shippingAddress;
  return {
    ...splitName(a.name),
    addressLine1: a.street,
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
    shippingAddress: recipient(input),
  };
}

export function buildQuoteBody(input: PrintOrderInput) {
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

import type { Address } from '@/db/schema';
import { additionText, streetLine } from '@/lib/orders/address';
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

function recipient(input: PrintOrderInput) {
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

import { streetLine } from '@/lib/orders/address';
import type { OrderStatus } from '@/lib/orders/status';
import type { PrintCall, PrintOrderInput, QuoteInput } from './types';

/**
 * Printumo API v1: codes, request bodies and statuses. Pure functions: the dry-run and the real client send the same.
 *
 * Source: https://printumo.com/api-docs, as summarised on 22 December 2026 in
 * docs/opdrachten/printumo-preview-2026-12-22.md. The page itself is not reachable from this container.
 */
export const PRINTUMO_BASE_URL = 'https://printumo.com/api/v1';

/** Order ids of a sandbox key start with this. Anything else is a real order. */
export const PRINTUMO_SANDBOX_PREFIX = 'sandbox-';

/** Fine art paper print, market 3, no border (required for paper). */
const FIXED = { print_type_id: 1, market_id: 3, passepartout_id: 1 } as const;

const SIZE_ID: Record<string, number> = { '30x40': 63, '50x70': 62 };

const FRAMING_ID: Record<string, number> = {
  'geen-lijst': 2,
  zwart: 6, // Black Wood
  wit: 18, // White Wood
  eik: 14, // Oak Nature, confirmed by Martijn on 22 December 2026
};

export const NO_SEMI_GLOSS = 'Printumo heeft geen zijdeglans';

export type PrintumoCodes = typeof FIXED & { size_id: number; framing_id: number };

/** Codes for a key of products.ts. Landscape has no code of its own: Printumo follows the shape of the image. */
export function printumoCodes(productKey: string): PrintumoCodes | { error: string } {
  const m = /^(30x40|50x70)-(mat|zijdeglans)-(geen-lijst|zwart|wit|eik)(-liggend)?$/.exec(productKey);
  if (!m) return { error: `Geen Printumo-code voor: ${productKey}` };
  // Printumo only prints matte. Never replace the customer's choice silently.
  if (m[2] === 'zijdeglans') return { error: NO_SEMI_GLOSS };
  return { ...FIXED, size_id: SIZE_ID[m[1]!]!, framing_id: FRAMING_ID[m[3]!]! };
}

/** A refusal before any call, or null when Printumo can make everything in this order. */
export function printumoRefusal(input: QuoteInput): PrintCall | null {
  for (const i of input.items) {
    const codes = printumoCodes(i.productKey);
    if ('error' in codes)
      return { ok: false, request: null, response: null, externalId: null, status: 'geweigerd', trackingUrl: null, error: codes.error, uncertain: false };
  }
  return null;
}

/** `webhookUrl`: see printumoWebhookUrl() in lib/webhooks.ts. null: the field is left out. */
export function buildPrintumoOrderBody(input: PrintOrderInput, webhookUrl: string | null) {
  const a = input.shippingAddress;
  return {
    line_items: input.items.map((i) => {
      const codes = printumoCodes(i.productKey);
      if ('error' in codes) throw new Error(codes.error);
      return { image_url: i.fileUrl, ...codes, quantity: i.quantity };
    }),
    shipping_address: {
      email: input.email,
      first_name: a.firstName,
      last_name: a.lastName,
      address1: streetLine(a),
      city: a.city,
      postcode: a.postalCode,
      country_code: a.country,
      ...(input.phone ? { phone_number: input.phone } : {}),
    },
    ...(webhookUrl ? { webhook_url: webhookUrl } : {}),
  };
}

/**
 * Printumo status → our order status (null = no change). Knows the statuses of the order itself (upper case) and of the
 * image order before it (pending, processing, completed, failed).
 */
export function mapPrintumoStatus(s: string | undefined | null): OrderStatus | null {
  switch ((s ?? '').toUpperCase()) {
    case 'PENDING_PAYMENT':
    case 'UNFULFILLED':
      return 'bij_drukker_concept';
    case 'PRINTING_SCHEDULED':
    case 'PRINTING_STARTED':
    case 'PRINTED':
      return 'in_productie';
    case 'PARTIALLY_FULFILLED':
    case 'IN_TRANSIT':
      return 'verzonden';
    case 'DELIVERED':
      return 'geleverd';
    case 'PRINTING_SCHEDULING_FAILED':
    case 'PRINTING_ERRORED':
    case 'CANCELLED':
    case 'PRINTING_CANCELLED':
    case 'FAILED':
      return 'drukker_onzeker';
    default:
      return null;
  }
}

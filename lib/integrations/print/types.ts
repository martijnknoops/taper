import type { Address } from '@/db/schema';
import type { PrintPartner } from '@/lib/env';

export interface PrintItem {
  itemReferenceId: string;
  productKey: string;
  /** null when still TODO in products.ts */
  productUid: string | null;
  fileUrl: string;
  quantity: number;
}

export interface PrintOrderInput {
  orderNumber: string;
  orderId: string;
  email: string;
  phone: string | null;
  shippingAddress: Address;
  items: PrintItem[];
  /** From a quote for this order. Missing: Gelato takes the cheapest method itself (its documented default). */
  shipmentMethodUid?: string | null;
}

/** Input for a quote: the same as an order, without a chosen shipping method. */
export type QuoteInput = Omit<PrintOrderInput, 'shipmentMethodUid'>;

/** Outcome of one call. `request` is exactly what was (or would be) sent, never containing the API key. */
export interface PrintCall {
  ok: boolean;
  request: unknown;
  response: unknown;
  externalId: string | null;
  /** Provider status in our words (see mapPrinterStatus). */
  status: string;
  trackingUrl: string | null;
  error: string | null;
  /** true when we don't know whether the provider received it (time-out, network error, 5xx). */
  uncertain: boolean;
  /** Remarks of the printer on an accepted order (Printumo). */
  warnings?: string[];
}

export interface PrintProvider {
  readonly partner: PrintPartner;
  readonly mode: 'mock' | 'draft' | 'live';
  /** Price and delivery time only; never creates an order. */
  quote(input: QuoteInput, timeoutMs?: number): Promise<PrintCall>;
  /** Gelato: a draft, not printed yet. Printumo has no drafts: an order that is real at once, so only after the confirm button. */
  createDraft(input: PrintOrderInput): Promise<PrintCall>;
  /** Turns a draft into a real order. Only allowed when mode === 'live' (checked by the caller AND here). */
  confirmDraft(externalId: string): Promise<PrintCall>;
  /** `listChecked`: the order was already looked for with getStatuses(), so do not fetch the same list again. */
  getStatus(externalId: string, opts?: { listChecked?: boolean }): Promise<PrintCall>;
  /** Printumo only: many orders with one look at the list. `found` has only the orders in it; `error`: the list could not be read. */
  getStatuses?(externalIds: string[]): Promise<{ found: Map<string, PrintCall>; error: string | null }>;
  /** Printumo only: looks up the order id of an accepted request. Read-only; ok only with an order id we may use. */
  findOrder?(imageOrderId: string): Promise<PrintCall>;
}

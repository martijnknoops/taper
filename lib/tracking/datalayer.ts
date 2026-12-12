import { FORMATS, FRAMES, PAPERS, type ProductChoice } from '@/lib/pricing';

/**
 * dataLayer events for Google Tag Manager in the GA4 e-commerce format (phase 9).
 * Docs: https://developers.google.com/analytics/devguides/collection/ga4/ecommerce?client_type=gtm
 *       https://developers.google.com/tag-platform/tag-manager/datalayer
 *
 * PRIVACY: the builders only accept product choices, amounts in cents and the order number. They never receive
 * e-mail, name, address, phone, route or coordinates, story, gift message or the access code from the URL, so those
 * cannot end up in the dataLayer. `containsPersonalData()` is an extra safety net used by tests and by pushEvent().
 *
 * Amounts: we store euro cents (integer); GA4 wants euros as a number (89 or 44.5).
 */

export const CURRENCY = 'EUR' as const;

export interface DataLayerItem {
  item_id: string;
  item_name: string;
  item_brand: 'Taper';
  item_category: 'Poster';
  item_variant: string;
  price: number;
  quantity: number;
}

export interface EcommerceEvent {
  event: 'view_item' | 'begin_checkout' | 'add_shipping_info' | 'add_payment_info' | 'purchase';
  ecommerce: {
    currency: typeof CURRENCY;
    value: number;
    items: DataLayerItem[];
    transaction_id?: string;
    shipping?: number;
  };
}
export interface SimpleEvent {
  event: 'sign_up' | 'generate_lead';
  method?: string;
  lead_source?: string;
}
export type TrackingEvent = EcommerceEvent | SimpleEvent;

/** Cents (integer) to euros for GA4, without floating point noise: 4450 → 44.5. */
export function centsToEuro(cents: number): number {
  if (!Number.isInteger(cents)) throw new Error('Bedragen zijn altijd gehele eurocenten');
  return Math.round(cents) / 100;
}

/** One poster as a GA4 item. `unitCents` comes from lib/pricing.ts (browser) or from the stored order (purchase). */
export function posterItem(product: ProductChoice, unitCents: number, quantity = 1): DataLayerItem {
  return {
    item_id: `poster-${product.format}-${product.frame}-${product.paper}`,
    item_name: `Poster ${FORMATS[product.format].label}`,
    item_brand: 'Taper',
    item_category: 'Poster',
    item_variant: `${FRAMES[product.frame].label}, ${PAPERS[product.paper].label.toLowerCase()}`,
    price: centsToEuro(unitCents),
    quantity,
  };
}

function ecommerce(event: EcommerceEvent['event'], product: ProductChoice, unitCents: number): EcommerceEvent {
  const item = posterItem(product, unitCents);
  return { event, ecommerce: { currency: CURRENCY, value: centsToEuro(unitCents * item.quantity), items: [item] } };
}

/** Editor opened: the poster as currently chosen. */
export const viewItemEvent = (product: ProductChoice, unitCents: number) => ecommerce('view_item', product, unitCents);
/** Checkout overview opened. */
export const beginCheckoutEvent = (product: ProductChoice, unitCents: number) => ecommerce('begin_checkout', product, unitCents);
/** Customer details filled in. */
export const addShippingInfoEvent = (product: ProductChoice, unitCents: number) => ecommerce('add_shipping_info', product, unitCents);
/** Sent on to the payment page. */
export const addPaymentInfoEvent = (product: ProductChoice, unitCents: number) => ecommerce('add_payment_info', product, unitCents);

/** Only what purchaseEvent() needs from an order: never pass the whole order row. */
export interface PurchaseInput {
  number: string;
  subtotalCents: number;
  shippingCents: number;
  items: { format: ProductChoice['format']; paper: ProductChoice['paper']; frame: ProductChoice['frame']; unitPriceCents: number; quantity: number }[];
}

/**
 * Paid order. `value` = sum of price × quantity (GA4 definition, without shipping); `shipping` separately.
 * Takes the amounts stored with the order, never the current prices.
 */
export function purchaseEvent(o: PurchaseInput): EcommerceEvent {
  const items = o.items.map((i) => posterItem({ format: i.format, paper: i.paper, frame: i.frame }, i.unitPriceCents, i.quantity));
  return {
    event: 'purchase',
    ecommerce: {
      transaction_id: o.number,
      currency: CURRENCY,
      value: centsToEuro(o.subtotalCents),
      shipping: centsToEuro(o.shippingCents),
      items,
    },
  };
}

/** Waiting list sign-up confirmed (double opt-in click). */
export const signUpEvent = (): SimpleEvent => ({ event: 'sign_up', method: 'wachtlijst' });
/** Contact form for races and clubs sent. */
export const generateLeadEvent = (): SimpleEvent => ({ event: 'generate_lead', lead_source: 'wedstrijden_en_clubs' });

/** Allowed shape of an order number in the dataLayer. Anything else is suspicious. */
const ORDER_NUMBER = /^TP-\d{4}-\d{5}$/;

/**
 * Safety net: true when an event looks like it contains personal data (e-mail, phone, postcode + street, coordinates,
 * long free text, tokens). Never a reason to relax the builders above.
 */
export function containsPersonalData(e: unknown): boolean {
  const strings: string[] = [];
  const walk = (v: unknown, key = '') => {
    if (typeof v === 'string') {
      if (key === 'transaction_id' && ORDER_NUMBER.test(v)) return;
      strings.push(v);
    } else if (typeof v === 'number') {
      // Coordinates look like 50.93 / 5.33 with many decimals; prices have at most 2.
      if (!Number.isInteger(v * 100) && Math.abs(v) <= 180) strings.push(String(v));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(e);
  return strings.some(
    (s) =>
      s.includes('@') ||
      /\d{6,}/.test(s.replace(/[\s.\-/()+]/g, '')) || // phone numbers, long ids
      /^-?\d+\.\d{3,}$/.test(s) || // coordinates
      /[A-Za-z0-9_-]{24,}/.test(s) || // tokens, access codes
      s.length > 80 || // free text such as a story or a gift message
      /\b\d{4}\s?[A-Z]{2}\b/.test(s), // Dutch postcode
  );
}

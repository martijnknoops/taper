import { env } from '@/lib/env';
import type { DeliveryEstimate } from '@/lib/delivery';
import { printProvider, printProviderFor, shipmentMethods, type PrintCall, type PrintProvider, type QuoteInput } from '@/lib/integrations/print';
import { cheapestMethod, type ShipmentMethod } from '@/lib/integrations/print/gelato-body';
import { productKey, productUid } from '@/lib/integrations/print/products';
import type { Orientation } from '@/lib/poster/types';
import type { Country, Format, Frame, Paper } from '@/lib/pricing';
import { absoluteUrl } from '@/lib/site';

/**
 * Delivery estimates from Gelato's quote (phase 15). A quote is a price and time request: it never creates an order, so
 * it may run before the customer paid (Martijn's assignment, docs/beslissingen.md).
 * Docs: https://dashboard.gelato.com/docs/orders/v4/quote/ (read through search results only, see beslissingen.md)
 *
 * Privacy: before the order exists Gelato only gets product, country, postal code and city. The other fields Gelato
 * requires get fixed placeholders, never the customer's name, street or e-mail.
 */
export const ESTIMATE_TIMEOUT_MS = 4000;
const CACHE_MS = 10 * 60_000;

export interface EstimateRequest {
  format: Format;
  paper: Paper;
  frame: Frame;
  orientation: Orientation;
  country: Country;
  postalCode: string;
  city: string;
}

function quoteInput(r: EstimateRequest): QuoteInput {
  const key = productKey(r.format, r.paper, r.frame, r.orientation);
  return {
    orderNumber: 'levertijd',
    orderId: 'levertijd',
    email: 'levertijd@example.com',
    phone: null,
    shippingAddress: {
      firstName: 'Taper',
      lastName: 'Levertijd',
      street: 'Voorbeeldstraat',
      houseNumber: '1',
      addition: '',
      postalCode: r.postalCode,
      city: r.city || (r.country === 'BE' ? 'Brussel' : 'Utrecht'),
      country: r.country,
    },
    // Gelato asks for a file with printable products. There is no print file yet, so a public image of the site.
    items: [{ itemReferenceId: 'poster', productKey: key, productUid: productUid(key), fileUrl: absoluteUrl('/logo/taper-icoon-geel-512.png'), quantity: 1 }],
  };
}

const cache = new Map<string, { at: number; value: DeliveryEstimate }>();
export const clearEstimateCache = () => cache.clear();

/** Invented example dates (mock printer) may only be seen where the payments are fake as well. */
function mayEstimate(provider: PrintProvider): boolean {
  return provider.mode !== 'mock' || env().modes.payments === 'mock';
}

/** The expected period, or null when Gelato gives no usable answer within 4 seconds. Never throws. */
export async function estimateDelivery(r: EstimateRequest): Promise<DeliveryEstimate | null> {
  const postalCode = r.postalCode.replace(/\s/g, '').toUpperCase();
  const id = JSON.stringify([r.format, r.paper, r.frame, r.orientation, r.country, postalCode, r.city.trim().toLowerCase()]);
  const hit = cache.get(id);
  // So the customer's order stores the same period as the checkout showed a moment ago.
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  try {
    const provider = printProvider();
    if (!mayEstimate(provider)) return null;
    // Printumo has no quote and gives no delivery period: the customer sees the general delivery time.
    if (provider.partner === 'printumo') return null;
    const call = await provider.quote(quoteInput(r), ESTIMATE_TIMEOUT_MS);
    const method = call.ok ? cheapestMethod(shipmentMethods(provider.partner, call.response)) : null;
    if (!method?.minDeliveryDate || !method.maxDeliveryDate) {
      console.warn(`[levertijd] geen bruikbare offerte: ${call.error ?? 'geen leverdatums in het antwoord'}`);
      return null;
    }
    const value: DeliveryEstimate = { from: method.minDeliveryDate, to: method.maxDeliveryDate, shipmentMethodUid: method.uid, quotedAt: new Date().toISOString() };
    if (cache.size > 500) cache.clear();
    cache.set(id, { at: Date.now(), value });
    return value;
  } catch (e) {
    console.warn(`[levertijd] mislukt: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

export interface DeliveryTimeRow {
  product: string;
  country: Country;
  methods: ShipmentMethod[];
  /** The method an order would use. */
  chosen: ShipmentMethod | null;
  error: string | null;
  call: Pick<PrintCall, 'request' | 'response'>;
}

/** The example addresses of the admin button: a central postal code per country, no person. */
const EXAMPLES = [
  { country: 'BE', postalCode: '1000', city: 'Brussel' },
  { country: 'NL', postalCode: '3511 AA', city: 'Utrecht' },
] as const;
const EXAMPLE_PRODUCTS = [
  { label: 'Poster 30 × 40, zonder lijst', format: '30x40', frame: 'geen' },
  { label: 'Poster 50 × 70, met lijst (zwart)', format: '50x70', frame: 'zwart' },
] as const;

/** "Levertijden opvragen" in /beheer/drukker: four quotes, read-only, never an order. */
export async function lookUpDeliveryTimes(provider: PrintProvider = printProviderFor('gelato')): Promise<DeliveryTimeRow[]> {
  return Promise.all(
    EXAMPLE_PRODUCTS.flatMap((p) =>
      EXAMPLES.map(async (a): Promise<DeliveryTimeRow> => {
        const call = await provider.quote(quoteInput({ ...p, ...a, paper: 'mat', orientation: 'staand' }));
        const methods = call.ok ? shipmentMethods(provider.partner, call.response) : [];
        const error = call.error ?? (methods.length ? null : 'Geen verzendmethodes in het antwoord.');
        return { product: p.label, country: a.country, methods, chosen: cheapestMethod(methods), error, call: { request: call.request, response: call.response } };
      }),
    ),
  );
}

/** Shortest and longest delivery over all rows, for the method an order would use. */
export function deliveryRange(rows: DeliveryTimeRow[]): { minDays: number; maxDays: number } | null {
  const min = rows.map((r) => r.chosen?.minDeliveryDays).filter((d): d is number => typeof d === 'number');
  const max = rows.map((r) => r.chosen?.maxDeliveryDays).filter((d): d is number => typeof d === 'number');
  return min.length && max.length ? { minDays: Math.min(...min), maxDays: Math.max(...max) } : null;
}

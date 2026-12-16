import type { PriceBreakdown, ProductChoice } from '@/lib/pricing';

/**
 * Personal discount codes for the soft launch (phase 16): one poster without a frame for € 1 in total.
 * A separate layer on top of lib/pricing.ts: the normal prices never change. Pure (no database), so the checkout page and
 * the server use the same rules; the server always calculates again. Database part: lib/orders/discount.ts.
 */

/** What the customer pays in total, shipping included. Decision Martijn, 16 December 2026. */
export const DISCOUNT_TOTAL_CENTS = 100;

export interface DiscountedPrice extends PriceBreakdown {
  discountCents: number;
}

/** Total becomes € 1: discount = full price (with shipping, if that ever costs something) minus 100 cents. */
export function applyDiscount(price: PriceBreakdown): DiscountedPrice {
  const discountCents = Math.max(0, price.totalCents - DISCOUNT_TOTAL_CENTS);
  return { ...price, discountCents, totalCents: price.totalCents - discountCents };
}

export const DISCOUNT_REASONS = ['onbekend', 'verlopen', 'gebruikt', 'in_gebruik', 'uitgeschakeld', 'lijst', 'aantal'] as const;
export type DiscountReason = (typeof DISCOUNT_REASONS)[number];

export const DISCOUNT_MESSAGES: Record<DiscountReason, string> = {
  onbekend: 'Deze kortingscode kennen we niet. Kijk na of je ze juist hebt overgenomen.',
  verlopen: 'Deze kortingscode is verlopen.',
  gebruikt: 'Deze kortingscode is al gebruikt. Elke code werkt één keer.',
  in_gebruik: 'Deze kortingscode hoort bij een bestelling die nog op betaling wacht. Rond die betaling af, of probeer het opnieuw zodra ze verlopen is.',
  uitgeschakeld: 'Deze kortingscode werkt niet meer.',
  lijst: 'Deze kortingscode geldt alleen voor een poster zonder lijst.',
  aantal: 'Deze kortingscode geldt voor één poster per bestelling.',
};

export const isDiscountReason = (v: unknown): v is DiscountReason => (DISCOUNT_REASONS as readonly unknown[]).includes(v);

/** Only one poster, and only without a frame. Format, paper, style and several routes are free to choose. */
export function productProblem(p: Pick<ProductChoice, 'frame'>, quantity = 1): DiscountReason | null {
  if (p.frame !== 'geen') return 'lijst';
  if (quantity !== 1) return 'aantal';
  return null;
}

/** No 0/O and no 1/I/L: readable on paper and over the phone. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE = new RegExp(`^TAPER([${CODE_ALPHABET}]{4})([${CODE_ALPHABET}]{4})$`);

/** "taper 7kq4 m9xd" → "TAPER-7KQ4-M9XD"; null when it cannot be one of our codes. */
export function normalizeCode(input: string): string | null {
  const m = input.slice(0, 60).toUpperCase().replace(/[^A-Z0-9]/g, '').match(CODE);
  return m ? `TAPER-${m[1]}-${m[2]}` : null;
}

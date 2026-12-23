import { formatEuro, type PriceBreakdown, type ProductChoice } from '@/lib/pricing';

/**
 * Personal discount codes (phase 16; own amount and frame choice since 23 December 2026). Every code has its own rule.
 * A separate layer on top of lib/pricing.ts: the normal prices never change. Pure (no database), so the checkout page and
 * the server use the same rules; the server always calculates again. Database part: lib/orders/discount.ts.
 */

/** 'eindprijs': the customer pays this amount in total, shipping included. 'bedrag': this amount off the total. */
export const DISCOUNT_KINDS = ['eindprijs', 'bedrag'] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

export const DISCOUNT_APPLIES_TO = ['zonder_lijst', 'met_lijst', 'beide'] as const;
export type DiscountAppliesTo = (typeof DISCOUNT_APPLIES_TO)[number];

export interface DiscountRule {
  kind: DiscountKind;
  amountCents: number;
  appliesTo: DiscountAppliesTo;
}

/**
 * What always remains to be paid with 'bedrag', so there is always a Mollie payment. Mollie's own minimum is lower:
 * € 0.02 for Bancontact (https://docs.mollie.com/docs/bancontact), € 0.01 for iDEAL (https://docs.mollie.com/docs/ideal).
 */
export const MIN_PAYMENT_CENTS = 100;

/** Limits of the amount of a code, for both kinds. Same limits in the database (discount_codes_amount_check). */
export const DISCOUNT_MIN_CENTS = 100;
export const DISCOUNT_MAX_CENTS = 20_000;
/** What the form in /beheer starts with. */
export const DEFAULT_AMOUNT_CENTS: Record<DiscountKind, number> = { eindprijs: 100, bedrag: 500 };

export interface DiscountedPrice extends PriceBreakdown {
  discountCents: number;
}

/** The total (with shipping, if that ever costs something) minus the discount. Never higher than the normal price. */
export function applyDiscount(price: PriceBreakdown, rule: DiscountRule): DiscountedPrice {
  const wanted = rule.kind === 'eindprijs' ? price.totalCents - rule.amountCents : Math.min(rule.amountCents, price.totalCents - MIN_PAYMENT_CENTS);
  const discountCents = Math.max(0, wanted);
  return { ...price, discountCents, totalCents: price.totalCents - discountCents };
}

export const APPLIES_TO_LABELS: Record<DiscountAppliesTo, string> = { zonder_lijst: 'zonder lijst', met_lijst: 'met lijst', beide: 'met en zonder lijst' };

/** For /beheer: "€ 5 korting · met en zonder lijst" or "Eindprijs € 1 · zonder lijst". */
export function describeRule(r: DiscountRule): string {
  const amount = formatEuro(r.amountCents);
  return `${r.kind === 'eindprijs' ? `Eindprijs ${amount}` : `${amount} korting`} · ${APPLIES_TO_LABELS[r.appliesTo]}`;
}

/** "5", "5,5" or "12.50" → cents; null when it is not an amount. */
export function parseEuros(text: string): number | null {
  const m = text.trim().match(/^(\d{1,5})(?:[.,](\d{1,2}))?$/);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}

export const DISCOUNT_REASONS = ['onbekend', 'verlopen', 'gebruikt', 'in_gebruik', 'uitgeschakeld', 'lijst', 'geen_lijst', 'aantal'] as const;
export type DiscountReason = (typeof DISCOUNT_REASONS)[number];

export const DISCOUNT_MESSAGES: Record<DiscountReason, string> = {
  onbekend: 'Deze kortingscode kennen we niet. Kijk na of je ze juist hebt overgenomen.',
  verlopen: 'Deze kortingscode is verlopen.',
  gebruikt: 'Deze kortingscode is al gebruikt. Elke code werkt één keer.',
  in_gebruik: 'Deze kortingscode hoort bij een bestelling die nog op betaling wacht. Rond die betaling af, of probeer het opnieuw zodra ze verlopen is.',
  uitgeschakeld: 'Deze kortingscode werkt niet meer.',
  lijst: 'Deze kortingscode geldt alleen voor een poster zonder lijst.',
  geen_lijst: 'Deze kortingscode geldt alleen voor een poster met lijst.',
  aantal: 'Deze kortingscode geldt voor één poster per bestelling.',
};

/** Back at checkout after a trip to the editor, where the frame was changed: the code that was applied no longer fits. */
export const DROPPED_MESSAGES: Partial<Record<DiscountReason, string>> = {
  lijst: 'Je kortingscode is vervallen: ze geldt alleen voor een poster zonder lijst.',
  geen_lijst: 'Je kortingscode is vervallen: ze geldt alleen voor een poster met lijst.',
};

export const isDiscountReason = (v: unknown): v is DiscountReason => (DISCOUNT_REASONS as readonly unknown[]).includes(v);

/** Only one poster, with or without a frame as the code says. Format, paper, style and several routes are free to choose. */
export function productProblem(p: Pick<ProductChoice, 'frame'>, rule: Pick<DiscountRule, 'appliesTo'>, quantity = 1): DiscountReason | null {
  const framed = p.frame !== 'geen';
  if (framed && rule.appliesTo === 'zonder_lijst') return 'lijst';
  if (!framed && rule.appliesTo === 'met_lijst') return 'geen_lijst';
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

import { CODE_ALPHABET } from '@/lib/discount';
import { formatEuro, type PriceBreakdown } from '@/lib/pricing';

/**
 * Gift cards (phase 18), the pure rules: no database, so the pages and the server share them. The server always
 * calculates again. Database part: lib/gift-cards/. Decisions: docs/beslissingen.md, "Fase 18".
 */

/** Same length as the message on the poster (texts.msg in lib/orders/validation.ts). */
export const GIFT_MESSAGE_MAX = 90;
/** A card can be sent to the recipient at most this many months from now. */
export const MAX_SCHEDULE_MONTHS = 3;

const CODE = new RegExp(`^TAPERBON([${CODE_ALPHABET}]{4})([${CODE_ALPHABET}]{4})$`);

/** "taper bon 7kq4 m9xd" → "TAPER-BON-7KQ4-M9XD"; null when it is not a gift card code. Never overlaps with a discount code. */
export function normalizeGiftCode(input: string): string | null {
  const m = input
    .slice(0, 60)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .match(CODE);
  return m ? `TAPER-BON-${m[1]}-${m[2]}` : null;
}

/** Typed by somebody who clearly means a gift card, also when there is a typo in it. */
export const looksLikeGiftCode = (input: string) => /^TAPERBON/.test(input.toUpperCase().replace(/[^A-Z0-9]/g, ''));

export interface GiftCardPrice extends PriceBreakdown {
  giftCardCents: number;
}

/** The card pays as much as it can; what is left goes to Mollie. The rest of the balance stays on the card. */
export function applyGiftCard(price: PriceBreakdown, balanceCents: number): GiftCardPrice {
  const giftCardCents = Math.min(Math.max(0, balanceCents), price.totalCents);
  return { ...price, giftCardCents, totalCents: price.totalCents - giftCardCents };
}

export const GIFT_CARD_REASONS = ['onbekend', 'verlopen', 'op', 'uitgeschakeld', 'gewijzigd'] as const;
export type GiftCardReason = (typeof GIFT_CARD_REASONS)[number];

export const GIFT_CARD_MESSAGES: Record<GiftCardReason, string> = {
  onbekend: 'Deze cadeaubon kennen we niet. Kijk na of je de code juist hebt overgenomen.',
  verlopen: 'Deze cadeaubon is verlopen.',
  op: 'Het saldo van deze cadeaubon is op. Loopt er nog een betaling met deze bon? Dan komt het bedrag terug als die niet lukt.',
  uitgeschakeld: 'Deze cadeaubon werkt niet meer.',
  gewijzigd: 'Het saldo van deze cadeaubon is intussen veranderd.',
};

export const isGiftCardReason = (v: unknown): v is GiftCardReason =>
  (GIFT_CARD_REASONS as readonly unknown[]).includes(v);

/** Adds months to YYYY-MM-DD. A day that does not exist becomes the last day of that month (31 August + 6 = 28 February). */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Last day the buyer may choose for sending; never after the card itself has expired. */
export const lastSendDate = (today: string, validMonths: number) =>
  addMonths(today, Math.min(MAX_SCHEDULE_MONTHS, validMonths));

const DAY = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'long', timeZone: 'UTC' });
/** "2027-12-17" → "17 december 2027". */
export const formatDay = (day: string) => DAY.format(new Date(`${day}T00:00:00Z`));

export interface GiftCardLimits {
  minCents: number;
  maxCents: number;
}

/** Whole euros between the limits. Returns the message for the buyer, or null when the amount is fine. */
export function amountProblem(amountCents: number, { minCents, maxCents }: GiftCardLimits): string | null {
  if (Number.isInteger(amountCents) && amountCents % 100 === 0 && amountCents >= minCents && amountCents <= maxCents)
    return null;
  return `Kies een bedrag in hele euro's, van ${formatEuro(minCents)} tot ${formatEuro(maxCents)}.`;
}

/** 24 → "2 jaar", 18 → "18 maanden". Always from the setting, so the texts and the cards cannot differ. */
export function validityText(months: number): string {
  if (months % 12 === 0) return `${months / 12} jaar`;
  return months === 1 ? '1 maand' : `${months} maanden`;
}

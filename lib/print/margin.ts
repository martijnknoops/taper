import type { Env } from '@/lib/env';
import { formatEuro, PRICES } from '@/lib/pricing';

/**
 * Below this selling price (incl. btw) a framed 50 × 70 costs money at Gelato. Not a selling price, only a warning level.
 * Break-even follows from docs/opdrachten/prijzen-2026-12-22.md: at € 99 the loss is € 4,51 after btw (21 %), print,
 * shipping and Mollie (1,4 % + € 0,25), so € 99 + 4,51 / (1 / 1,21 - 0,014) = about € 104,55, rounded up to € 105.
 * GELATO_REFERENCE_COST_BE_CENTS cannot be used: it has no shipping and no btw, so it would never warn at € 99.
 * For black and white frames; natural wood costs a few euros more.
 */
export const GELATO_FRAMED_50X70_BREAK_EVEN_CENTS = 10500;

/** Warning for Beheer → Systeem while production prints at Gelato with prices that are based on Printumo. */
export function gelatoLossWarning(e: Pick<Env, 'platform' | 'printPartner'>, priceCents: number = PRICES.framed['50x70']): string | null {
  if (e.platform.vercelEnv !== 'production' || e.printPartner !== 'gelato' || priceCents >= GELATO_FRAMED_50X70_BREAK_EVEN_CENTS) return null;
  return `Gelato is de drukker, maar 50 × 70 ingelijst kost ${formatEuro(priceCents)}. Onder ongeveer ${formatEuro(GELATO_FRAMED_50X70_BREAK_EVEN_CENTS)} verlies je bij Gelato geld op elke bestelling.`;
}

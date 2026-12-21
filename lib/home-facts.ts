import { GENERAL_DELIVERY, type GeneralDelivery } from '@/lib/delivery';
import { PRICES, formatEuro } from '@/lib/pricing';

/**
 * The four short facts in the top block of the homepage (assignment homepage-hero, 21 December 2026).
 * Price from lib/pricing.ts (the lowest poster price, computed), delivery days from GENERAL_DELIVERY.maxDays.
 * "Gratis" only while shipping costs nothing to both countries.
 */
export function homeFacts(general: GeneralDelivery | null = GENERAL_DELIVERY, prices = PRICES): string[] {
  const from = Math.min(...Object.values(prices.poster));
  const free = Object.values(prices.shipping).every((c) => c === 0);
  const delivery = `${free ? 'Gratis geleverd' : 'Geleverd'} in België en Nederland` + (general ? `, binnen ${general.maxDays} dagen` : '');
  return [`Vanaf ${formatEuro(from)}`, '30 × 40 of 50 × 70 cm', 'Met of zonder houten lijst', delivery];
}

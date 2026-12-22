/**
 * Expected delivery (phase 15). Two kinds, never mixed up:
 * - DeliveryEstimate: the period Gelato returned for this poster and address (lib/print/delivery.ts);
 * - GENERAL_DELIVERY: the general wording Martijn chooses after "Levertijden opvragen" in /beheer/drukker.
 * No estimate and no general wording = show nothing. Never an invented date.
 */
export interface DeliveryEstimate {
  /** YYYY-MM-DD, as returned by Gelato. */
  from: string;
  to: string;
  /** The shipping method the estimate belongs to; the order uses the same one (lib/print/service.ts). */
  shipmentMethodUid: string;
  quotedAt: string;
}

export interface GeneralDelivery {
  /** Full sentence, e.g. for the FAQ and the short facts. */
  text: string;
  /** Days from order to delivery, production included: used for the structured data. */
  minDays: number;
  maxDays: number;
}

/**
 * General delivery time, confirmed by Martijn on 21 December 2026 (docs/opdrachten/paginas-invullen-2026-12-21.md).
 * Set to null to hide it everywhere (the site then shows nothing about it, and the structured data has no deliveryTime).
 */
export const GENERAL_DELIVERY = { text: 'Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.', minDays: 7, maxDays: 14 } as GeneralDelivery | null;

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/** "2026-12-22" → "22 december 2026" */
function dutchDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Verwachte levering: tussen 22 december 2026 en 24 december 2026", the general wording, or null (show nothing). */
export function deliveryText(e: Pick<DeliveryEstimate, 'from' | 'to'> | null | undefined, general: GeneralDelivery | null = GENERAL_DELIVERY): string | null {
  if (!e) return general?.text ?? null;
  return e.from === e.to ? `Verwachte levering: ${dutchDate(e.from)}` : `Verwachte levering: tussen ${dutchDate(e.from)} en ${dutchDate(e.to)}`;
}

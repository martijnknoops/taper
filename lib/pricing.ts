/**
 * THE ONLY PLACE WITH PRICES. All amounts in euro cents (integer), incl. btw.
 * Source: docs/briefing-taper-zone2.md, point 5 (voorlopige prijzen, incl. btw en levering in België).
 *
 * Prices are provisional and may change after quotes from the print partner.
 * Changing them is Martijn's decision (CLAUDE.md, point 7). Last change: 22 December 2026, € 39 / € 49, framed € 69 / € 99,
 * based on the costs of Printumo and for the preview only. With Gelato, 50 × 70 framed is sold at a loss: see
 * docs/opdrachten/prijzen-2026-12-22.md before this goes to main. Zijdeglans and several routes at no extra cost.
 */

export type Format = '30x40' | '50x70';
export type Paper = 'mat' | 'zijdeglans';
export type Frame = 'geen' | 'zwart' | 'eiken' | 'wit';
export type Country = 'BE' | 'NL';
/** Same values as COLLECTIONS in lib/poster/types.ts (kept here so pricing has no imports). */
export type Collection = 'zone2' | 'zone3';

export const FORMATS: Record<Format, { label: string; widthMm: number; heightMm: number }> = {
  '30x40': { label: '30 × 40 cm', widthMm: 300, heightMm: 400 },
  '50x70': { label: '50 × 70 cm', widthMm: 500, heightMm: 700 },
};

export const FRAMES: Record<Frame, { label: string; colour: string | null }> = {
  geen: { label: 'Geen lijst', colour: null },
  zwart: { label: 'Zwart hout', colour: '#1b1b1b' },
  eiken: { label: 'Eiken', colour: '#c9a77c' },
  wit: { label: 'Wit hout', colour: '#f2f1ee' },
};

export const PAPERS: Record<Paper, { label: string }> = {
  mat: { label: 'Mat' },
  zijdeglans: { label: 'Zijdeglans' },
};

export const PRICES = {
  poster: { '30x40': 3900, '50x70': 4900 } satisfies Record<Format, number>,
  /** One price per format for every frame colour (zwart, wit, eik). */
  framed: { '30x40': 6900, '50x70': 9900 } satisfies Record<Format, number>,
  /** Mat or zijdeglans is a choice of finish, not of price (Martijn, 14 December 2026); also with a frame. */
  zijdeglansSurcharge: 0 as number,
  /**
   * TODO(Martijn): digital version price not decided yet (briefing: "nog te bepalen"). null = not for sale, and the
   * option is hidden everywhere (editor and texts), not shown as "prijs volgt".
   */
  digital: null as number | null,
  /** TODO(Martijn): gift wrap price not decided yet. null = not for sale, and hidden everywhere (see docs/lancering.md). */
  giftWrap: null as number | null,
  shipping: {
    BE: 0, // included in the price (briefing)
    NL: 0, // included in the price (Martijn, 14 December 2026)
  } satisfies Record<Country, number>,
  /**
   * Zone 3 (elevation art, phase 11). Same posters, frames and papers as Zone 2; zijdeglans costs the same surcharge.
   * Zone 3 is parked (lib/features.ts); these prices stay null until it comes back.
   * TODO(Martijn): prices not decided yet. null = Zone 3 can be designed, the price shows "Prijs volgt", ordering is
   * refused (also by the server).
   */
  zone3: {
    poster: { '30x40': null, '50x70': null } as Record<Format, number | null>,
    framed: { '30x40': null, '50x70': null } as Record<Format, number | null>,
  },
  /**
   * Surcharge per poster with several routes (parts of a race or stages), Zone 2 and Zone 3.
   * 0 = same price as one route (Martijn, 17 December 2026). null would mean: can be designed, not ordered.
   */
  multiRouteSurcharge: 0 as number | null,
} as const;

export interface ProductChoice {
  format: Format;
  paper: Paper;
  frame: Frame;
  /** Default zone2. */
  collection?: Collection;
  /** Several routes on one print. Default false. */
  multiRoute?: boolean;
}

/** Thrown when a price is still `null` (TODO Martijn): that poster cannot be ordered yet. */
export class NotForSaleError extends Error {
  constructor() {
    super('Deze poster kan je nog niet bestellen: de prijs volgt.');
    this.name = 'NotForSaleError';
  }
}

/** Base price of the poster (without paper surcharge), or null when it has no price yet. */
function basePrice(p: ProductChoice): number | null {
  const table = (p.collection ?? 'zone2') === 'zone3' ? PRICES.zone3 : PRICES;
  return p.frame === 'geen' ? table.poster[p.format] : table.framed[p.format];
}

/** Price of one poster, or null while a price it needs is still TODO (then it cannot be ordered). */
export function unitPriceOrNull(p: ProductChoice): number | null {
  const base = basePrice(p);
  if (base === null) return null;
  if (p.multiRoute && PRICES.multiRouteSurcharge === null) return null;
  return base + (p.paper === 'zijdeglans' ? PRICES.zijdeglansSurcharge : 0) + (p.multiRoute ? PRICES.multiRouteSurcharge! : 0);
}

/** Price of one poster. Throws NotForSaleError while a price it needs is still null. */
export function unitPriceCents(p: ProductChoice): number {
  const v = unitPriceOrNull(p);
  if (v === null) throw new NotForSaleError();
  return v;
}

export const isForSale = (p: ProductChoice) => unitPriceOrNull(p) !== null;

export interface PriceBreakdown {
  lines: { label: string; cents: number }[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

/** Throws NotForSaleError while a price it needs is still null. */
export function priceBreakdown(p: ProductChoice, country: Country = 'BE', quantity = 1): PriceBreakdown {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error('Ongeldig aantal');
  unitPriceCents(p); // refuses anything without a price
  const base = basePrice(p)!;
  const zone3 = (p.collection ?? 'zone2') === 'zone3';
  const lines = [
    {
      label: `Poster ${zone3 ? 'Zone 3 ' : ''}${FORMATS[p.format].label}${p.frame === 'geen' ? '' : `, ingelijst (${FRAMES[p.frame].label.toLowerCase()})`}`,
      cents: base * quantity,
    },
  ];
  // A surcharge of 0 gets no line: the customer never sees "+ € 0".
  if (p.paper === 'zijdeglans' && PRICES.zijdeglansSurcharge > 0) lines.push({ label: 'Zijdeglanspapier', cents: PRICES.zijdeglansSurcharge * quantity });
  if (p.multiRoute && PRICES.multiRouteSurcharge! > 0) lines.push({ label: 'Meerdere routes', cents: PRICES.multiRouteSurcharge! * quantity });
  const subtotalCents = lines.reduce((s, l) => s + l.cents, 0);
  const shippingCents = PRICES.shipping[country];
  return { lines, subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
}

/** Extra cost of a frame compared with the same poster without a frame (Zone 2), e.g. 4400 for 30 × 40. */
export function frameSurchargeCents(format: Format): number {
  return PRICES.framed[format] - PRICES.poster[format];
}

/** "+ € 44": the frame surcharge as shown in the editor and the price tables. */
export const frameSurchargeText = (format: Format) => `+\u00a0${formatEuro(frameSurchargeCents(format))}`;

/** "€ 39" or "€ 39,50" (Dutch notation). */
/** Non-breaking space between € and the amount, so "€ 5" never splits over two lines (phase 12). */
export function formatEuro(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error('Bedragen zijn altijd gehele eurocenten');
  const euros = Math.floor(Math.abs(cents) / 100);
  const rest = Math.abs(cents) % 100;
  const sign = cents < 0 ? '-' : '';
  return `${sign}€\u00a0${euros.toLocaleString('nl-BE')}${rest ? ',' + String(rest).padStart(2, '0') : ''}`;
}

/** Mollie wants a string with exactly two decimals, e.g. "39.00". Docs: https://docs.mollie.com/reference/create-payment */
export function toMollieAmount(cents: number): { currency: 'EUR'; value: string } {
  if (!Number.isInteger(cents) || cents <= 0) throw new Error('Ongeldig bedrag');
  return { currency: 'EUR', value: `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}` };
}

/** Inverse of toMollieAmount; returns null for anything that is not a clean 2-decimal amount. */
export function fromMollieAmount(value: string): number | null {
  if (!/^\d+\.\d{2}$/.test(value)) return null;
  const [eur, ct] = value.split('.') as [string, string];
  return Number(eur) * 100 + Number(ct);
}

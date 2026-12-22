import type { Address } from '@/db/schema';

/**
 * One place that turns the separate name and address fields into text (mails, admin, printer).
 * Notation, see docs/beslissingen.md (phase 14):
 * - Belgium: "Kerkstraat 12 bus 3" (bpost: the box number comes after the house number, preceded by "bus", no "b", "/" or "-").
 * - Netherlands: "Kerkstraat 12A", "Kerkstraat 12-2", "Havendijk 13 hs" (examples of PostNL).
 */
export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}

type StreetParts = Pick<Address, 'street' | 'houseNumber' | 'addition' | 'country'>;

/** "bus 3" (BE), "A" / "2-hoog" / "hs" (NL); empty when there is none. */
export function additionText(a: Pick<Address, 'addition' | 'country'>): string {
  const raw = a.addition.trim().replace(/^[\s/#.,-]+/, '');
  if (a.country === 'NL') return raw;
  const box = raw.replace(/^(bus|bte|boîte|boite|box)\b[\s.:]*/i, '');
  return box ? `bus ${box}` : '';
}

/** Street, house number and box/addition on one line. Orders from before phase 14 have everything in `street`. */
export function streetLine(a: StreetParts): string {
  const base = `${a.street} ${a.houseNumber}`.trim();
  const add = additionText(a);
  if (!add) return base;
  if (a.country === 'BE') return `${base} ${add}`;
  if (/^[A-Za-z]\d*$/.test(add)) return `${base}${add}`;
  return /^\d/.test(add) ? `${base}-${add}` : `${base} ${add}`;
}

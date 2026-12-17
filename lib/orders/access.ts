/**
 * Customer access to /bestelling/<number>, and since phase 18 in the same way to /cadeaubon/<id>. The secret code
 * arrives as ?t=... (Mollie redirect, mails); proxy.ts moves it into an httpOnly cookie that is only sent to that one
 * page, and redirects to the URL without the code.
 * Strictly necessary (functional) cookie: no consent needed. Never readable by scripts such as GTM.
 */
export const ORDER_COOKIE_MAX_AGE = 30 * 24 * 3600;

const NUMBER = /^TP-\d{4}-\d{5}$/;

export function isOrderNumber(v: string): boolean {
  return NUMBER.test(v);
}

export function orderCookieName(number: string): string {
  return `taper_bestelling_${number.replace(/[^A-Za-z0-9-]/g, '')}`;
}

export function giftCardCookieName(id: string): string {
  return `taper_cadeaubon_${id.replace(/[^a-f0-9-]/g, '')}`;
}

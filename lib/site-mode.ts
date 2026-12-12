import { env, type Env } from '@/lib/env';

/**
 * Showcase mode (SITE_MODE=etalage, phase 10): the site is public without any key. Visitors can look around and use the
 * editor in their browser, but nothing is sold, stored or sent. Guarded in three layers:
 * 1. proxy.ts answers 404 for shop/admin/API paths and for every server action request;
 * 2. every server action, route handler and service that writes or sends calls assertWinkel();
 * 3. db/client.ts refuses to open a database at all.
 */
export function isEtalage(e: Env = env()): boolean {
  return e.modes.site === 'etalage';
}

export class EtalageError extends Error {
  constructor() {
    super('Dit kan nog niet: de site is voorlopig alleen een etalage.');
  }
}

/** Throws in showcase mode. Call it first, before reading input, cookies or the database. */
export function assertWinkel(): void {
  if (isEtalage()) throw new EtalageError();
}

/** Plain 404 for route handlers in showcase mode. */
export function etalageNotFound(): Response {
  return new Response('Niet gevonden', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

/** Paths that do not exist in showcase mode (shop, order pages, waiting list links, admin, dev tools, API). */
export const ETALAGE_BLOCKED_PREFIXES = ['/bestellen', '/bestelling', '/wachtlijst', '/beheer', '/dev', '/api'] as const;

export function isBlockedInEtalage(pathname: string): boolean {
  return ETALAGE_BLOCKED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

import type { Env } from './env';
// Relative: next.config.ts also loads this file, without the @/ alias.
import { SEARCH_ENGINES_ALLOWED } from './features';

/**
 * Search engines may index the site only when the shop really sells (SHOP_MODE=live, which is never the case in the
 * showcase) and the soft launch is over (SEARCH_ENGINES_ALLOWED). Otherwise: crawling allowed (robots.txt), but `noindex, nofollow` as meta tag AND as X-Robots-Tag header on
 * every response, and no sitemap. A robots.txt block would hide the noindex from Google, so we do not block crawling.
 * Docs: https://developers.google.com/search/docs/crawling-indexing/block-indexing
 *       https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag
 */
export function indexingAllowed(e: Pick<Env, 'modes'>): boolean {
  return SEARCH_ENGINES_ALLOWED && e.modes.site === 'winkel' && e.modes.shop === 'live';
}

export const NOINDEX = 'noindex, nofollow';

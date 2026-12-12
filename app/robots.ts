import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';
import { indexingAllowed } from '@/lib/seo';

/**
 * While the shop does not really sell (test version or showcase), crawling is ALLOWED, so search engines can see the
 * `noindex` (meta tag + X-Robots-Tag header) and keep the site out of their results. A "Disallow: /" would hide that
 * noindex and the URLs could still show up. No sitemap in that case.
 * Docs: https://developers.google.com/search/docs/crawling-indexing/block-indexing
 */
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const e = env();
  const base = e.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  if (!indexingAllowed(e)) return { rules: { userAgent: '*', allow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/beheer', '/dev', '/api', '/bestelling', '/bestellen', '/wachtlijst'] },
    sitemap: `${base}/sitemap.xml`,
  };
}

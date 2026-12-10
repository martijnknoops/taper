import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

/** While the shop is a test version, search engines are asked not to index anything. */
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const e = env();
  const base = e.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  if (e.modes.shop !== 'live') return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/beheer', '/dev', '/api', '/bestelling', '/bestellen', '/wachtlijst'] },
    sitemap: `${base}/sitemap.xml`,
  };
}

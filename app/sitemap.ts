import type { MetadataRoute } from 'next';
import { notFound } from 'next/navigation';
import { env } from '@/lib/env';
import { indexingAllowed } from '@/lib/seo';
import { PUBLIC_PAGES } from '@/components/site/nav';
import { SITE_URL } from '@/lib/site';

/** Only while the site may be indexed (SHOP_MODE=live); otherwise proxy.ts answers 404 before this runs. */
export const dynamic = 'force-dynamic';

/**
 * Same list as the footer (components/site/nav.ts): every public page; admin, dev, API and order pages are not in it.
 * Zone 3 only while ZONE3_ENABLED is on (parked in phase 11b). URLs on www.taper.be, like the canonical URLs (phase 13).
 */
export const PAGES = PUBLIC_PAGES.map((p) => (p === '/' ? '' : p));

export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexingAllowed(env())) notFound();
  return PAGES.map((p) => ({ url: `${SITE_URL}${p || '/'}`, changeFrequency: 'monthly', priority: p === '' ? 1 : p === '/maak' ? 0.9 : 0.5 }));
}

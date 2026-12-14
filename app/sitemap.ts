import type { MetadataRoute } from 'next';
import { notFound } from 'next/navigation';
import { env } from '@/lib/env';
import { indexingAllowed } from '@/lib/seo';
import { PUBLIC_PAGES } from '@/components/site/nav';

/** Only while the site may be indexed (SHOP_MODE=live); otherwise proxy.ts answers 404 before this runs. */
export const dynamic = 'force-dynamic';

/** Same list as the footer (components/site/nav.ts); Zone 3 only while ZONE3_ENABLED is on (parked in phase 11b). */
export const PAGES = PUBLIC_PAGES.map((p) => (p === '/' ? '' : p));

export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexingAllowed(env())) notFound();
  const base = env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  return PAGES.map((p) => ({ url: `${base}${p || '/'}`, changeFrequency: 'monthly', priority: p === '' ? 1 : p === '/maak' ? 0.9 : 0.5 }));
}

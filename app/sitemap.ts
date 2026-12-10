import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

const PAGES = ['', '/maak', '/zone-2', '/cadeau', '/wedstrijden', '/over', '/vragen', '/voorwaarden', '/privacy', '/cookies', '/verzending-en-retour'];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  return PAGES.map((p) => ({ url: `${base}${p || '/'}`, changeFrequency: 'monthly', priority: p === '' ? 1 : p === '/maak' ? 0.9 : 0.5 }));
}

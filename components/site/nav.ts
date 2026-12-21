import { ZONE3_ENABLED } from '@/lib/features';

const ALL_NAV = [
  { href: '/maak', label: 'Maak je poster' },
  { href: '/zone-2', label: 'Zone 2' },
  { href: '/zone-3', label: 'Zone 3' },
  { href: '/cadeau', label: 'Cadeau' },
  { href: '/wedstrijden', label: 'Wedstrijden' },
  { href: '/over', label: 'Over Taper' },
  { href: '/vragen', label: 'Vragen' },
] as const;

/** Main menu. Zone 3 only while ZONE3_ENABLED is on (parked in phase 11b). */
export const MAIN_NAV = ALL_NAV.filter((l) => ZONE3_ENABLED || l.href !== '/zone-3');

export interface FooterGroup {
  title: 'Shop' | 'Hulp' | 'Taper';
  links: { href: string; label: string }[];
}

/** Footer in three groups (phase 12). The sitemap (app/sitemap.ts) is built from the same list. */
export const FOOTER_GROUPS: FooterGroup[] = [
  {
    title: 'Shop',
    links: [
      { href: '/maak', label: 'Maak je poster' },
      { href: '/zone-2', label: 'Zone 2' },
      ...(ZONE3_ENABLED ? [{ href: '/zone-3', label: 'Zone 3' }] : []),
      { href: '/cadeau', label: 'Cadeau' },
      { href: '/formaten', label: 'Formaten' },
    ],
  },
  {
    title: 'Hulp',
    links: [
      { href: '/je-route-exporteren', label: 'Route exporteren' },
      { href: '/vragen', label: 'Vragen' },
      { href: '/verzending-en-retour', label: 'Levering en retour' },
      { href: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Taper',
    links: [
      { href: '/over', label: 'Over Taper' },
      { href: '/wedstrijden', label: 'Wedstrijden' },
      { href: '/voorwaarden', label: 'Voorwaarden' },
      { href: '/privacy', label: 'Privacy' },
      { href: '/cookies', label: 'Cookies' },
    ],
  },
];

/** Every public page, for the sitemap and the layout tests. */
export const PUBLIC_PAGES: string[] = ['/', ...new Set(FOOTER_GROUPS.flatMap((g) => g.links.map((l) => l.href)))];

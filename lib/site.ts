/**
 * Fixed facts about the site itself: the public address and the social media accounts (phase 13).
 * Canonical URLs, sitemap and structured data use SITE_URL, also on a preview (which stays noindex), so search
 * engines only ever see the real domain.
 */
export const SITE_URL = 'https://www.taper.be';

/** The slogan (Martijn, 16 December 2026). Always taken from here. */
export const SLOGAN = 'Elke kilometer verdient een plek.';

export interface SocialLink {
  /** Used for the icon and in tests. */
  network: 'instagram' | 'facebook';
  /** Accessible name of the link. */
  label: string;
  /** Empty = the account does not exist (yet): the link is shown nowhere. */
  href: string;
}

/**
 * Social accounts, in this order in the footer and in the Organization `sameAs`.
 * Instagram confirmed by Martijn (15 December 2026). Facebook does not exist yet: fill in `href` to show it.
 */
const ALL_SOCIAL_LINKS: SocialLink[] = [
  { network: 'instagram', label: 'Taper op Instagram', href: 'https://www.instagram.com/taper.be/' },
  { network: 'facebook', label: 'Taper op Facebook', href: '' },
];

/** Only the accounts that exist. */
export const SOCIAL_LINKS: SocialLink[] = ALL_SOCIAL_LINKS.filter((l) => l.href.trim() !== '');

/** Absolute URL on the real domain for a path like "/vragen" ("/" for the homepage). */
export function absoluteUrl(path: string): string {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

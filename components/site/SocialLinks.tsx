import { SOCIAL_LINKS, type SocialLink } from '@/lib/site';

/**
 * Social links as plain links with an inline SVG icon: no script, font or image from Instagram or Meta is loaded,
 * so nothing is tracked without consent. 44 × 44 px click area, opens in a new tab.
 */
export function SocialLinks() {
  if (!SOCIAL_LINKS.length) return null;
  return (
    <ul className="mt-3 flex list-none gap-2 p-0" data-testid="socials">
      {SOCIAL_LINKS.map((l) => (
        <li key={l.network}>
          <a
            href={l.href}
            target="_blank"
            rel="noopener"
            aria-label={l.label}
            title={l.label}
            data-network={l.network}
            className="inline-grid size-11 place-items-center rounded-full text-[#c3c9d4] hover:text-white"
          >
            <Icon network={l.network} />
          </a>
        </li>
      ))}
    </ul>
  );
}

function Icon({ network }: { network: SocialLink['network'] }) {
  const common = { width: 24, height: 24, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const;
  if (network === 'instagram')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
      </svg>
    );
  return (
    <svg {...common} fill="currentColor">
      <path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v7h4v-7H16l.5-4h-3V9c0-.6.4-1 1-1Z" />
    </svg>
  );
}

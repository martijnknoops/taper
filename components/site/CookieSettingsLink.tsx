'use client';

import type { Cmp } from '@/lib/env';

/**
 * Re-opens the cookie banner of the CMP that GTM loads.
 * Docs: Cookiebot: https://www.cookiebot.com/en/developer/ ("renew": shows the dialog to change consent)
 *       CookieFirst: https://support.cookiefirst.com/en/articles/360011568738-cookie-banner-public-api-documentation/ (openPanel)
 */
export function CookieSettingsLink({ cmp, className }: { cmp: Cmp; className?: string }) {
  const open = () => {
    const w = window as unknown as { Cookiebot?: { renew?: () => void }; CookieFirst?: { openPanel?: () => void } };
    try {
      if (cmp === 'cookiebot') w.Cookiebot?.renew?.();
      else w.CookieFirst?.openPanel?.();
    } catch {
      /* CMP not loaded (yet), e.g. blocked by the browser */
    }
  };
  return (
    <button type="button" onClick={open} className={className} data-testid="cookie-instellingen">
      Cookie-instellingen
    </button>
  );
}

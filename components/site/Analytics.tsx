'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Sends one anonymous "page viewed" count per page. No cookies, no storage, no identifiers.
 * Respects Do Not Track and Global Privacy Control anyway.
 * Only rendered when ANALYTICS_MODE=live.
 */
export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === '1' || nav.globalPrivacyControl) return;
    try {
      navigator.sendBeacon('/api/a', path);
    } catch {
      /* ignore */
    }
  }, [path]);
  return null;
}

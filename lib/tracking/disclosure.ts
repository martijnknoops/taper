import { env } from '@/lib/env';

/**
 * Whether the privacy and cookie pages describe Google Analytics, Google Ads, Meta, the cookie banner and the cookie
 * choice. Decided by Martijn on 21 December 2026: tracking only comes with the go-live; until then those texts stay in
 * the code but are hidden, so the pages only describe what the site really does. Shown as soon as TRACKING_MODE or
 * ANALYTICS_MODE is not `off` (as effectively applied in lib/env.ts).
 */
export function trackingDisclosed(e = env()): boolean {
  return e.modes.tracking !== 'off' || e.modes.analytics !== 'off';
}

import { connection } from 'next/server';
import { readSettings } from './service';
import { isEtalage } from '@/lib/site-mode';
import { SETTING_DEFAULTS, type SiteSettings } from './schema';

/**
 * Settings for public pages. Read fresh from the database on every request, so a change in /beheer/instellingen
 * is visible on the next page view (no stale cache). `connection()` keeps Next.js from baking the values in at build time.
 * Docs: node_modules/next/dist/docs/app/api-reference/functions/connection.md
 *
 * Display only: if the database cannot be read, the site still renders without notice. Ordering itself is
 * guarded separately by assertOrdersOpen() inside createOrder()/startPayment().
 */
export async function publicSettings(): Promise<SiteSettings> {
  // Showcase: no database; the defaults (no order stop, no notice) let the pages be built statically.
  if (isEtalage()) return { bestelstop: { ...SETTING_DEFAULTS.bestelstop }, melding: { ...SETTING_DEFAULTS.melding } };
  await connection();
  try {
    return await readSettings();
  } catch (e) {
    console.error('[instellingen] lezen mislukt', e instanceof Error ? e.message : e);
    return { bestelstop: { ...SETTING_DEFAULTS.bestelstop }, melding: { ...SETTING_DEFAULTS.melding } };
  }
}

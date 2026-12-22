import { env } from '@/lib/env';

/**
 * Absolute, public URL of a file in public/ for use in a mail (phase 19), always from EMAIL_ASSET_URL (default
 * https://www.taper.be), never from the preview or localhost. Links (buttons) keep using siteUrl().
 */
export function emailAssetUrl(file: string): string {
  return `${env().EMAIL_ASSET_URL.replace(/\/$/, '')}/${file.replace(/^\//, '')}`;
}

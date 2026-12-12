import { env, GTM_ID_PATTERN } from '@/lib/env';

/**
 * Google Tag Manager with Consent Mode v2. Rendered only in the public site layout (never on /beheer, /dev or API
 * routes) and only when TRACKING_MODE=live with a valid NEXT_PUBLIC_GTM_ID.
 *
 * Order matters: the consent defaults (all denied, except security_storage) are set in the first script, BEFORE the
 * GTM container loads in the second. The cookie banner (CMP), GA4, Google Ads and the Meta pixel are configured in GTM,
 * not here.
 *
 * Docs: https://developers.google.com/tag-platform/security/guides/consent?consentmode=advanced
 *       https://support.google.com/tagmanager/answer/14847097 (install snippet)
 */
export const CONSENT_DEFAULTS = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  security_storage: 'granted',
  wait_for_update: 500,
} as const;

export function consentDefaultScript(): string {
  return [
    'window.dataLayer=window.dataLayer||[];',
    'function gtag(){dataLayer.push(arguments);}',
    `gtag('consent','default',${JSON.stringify(CONSENT_DEFAULTS)});`,
  ].join('');
}

/** The classic GTM loader. The id is validated with GTM_ID_PATTERN, so it cannot break out of the script. */
export function gtmLoaderScript(id: string): string {
  if (!GTM_ID_PATTERN.test(id)) throw new Error('Ongeldige GTM-container-ID');
  return (
    "(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});" +
    "var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;" +
    "j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})" +
    `(window,document,'script','dataLayer','${id}');`
  );
}

export function Tracking() {
  const e = env();
  if (e.modes.tracking !== 'live' || !e.gtmId) return null;
  return (
    <>
      <script id="consent-default" dangerouslySetInnerHTML={{ __html: consentDefaultScript() }} />
      <script id="gtm-loader" dangerouslySetInnerHTML={{ __html: gtmLoaderScript(e.gtmId) }} />
    </>
  );
}

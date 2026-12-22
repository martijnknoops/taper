import path from 'node:path';
import { z } from 'zod';

/**
 * Environment validation for Taper.
 *
 * Rules (see CLAUDE.md):
 * - Every integration has a *_MODE. Without its key, it ALWAYS runs in `mock`, whatever the mode says.
 * - Never log the value of a key. Only names and booleans ("is set") may be logged.
 *
 * Docs: https://zod.dev/api (zod v4)
 */

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

const emailList = z.preprocess(
  (v) => (typeof v === 'string' ? v : ''),
  z.string().transform((s) =>
    s
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  ),
);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  SHOP_MODE: z.preprocess(emptyToUndefined, z.enum(['test', 'live']).default('test')),
  /** winkel = full shop (default); etalage = public showcase without keys: nothing sold, stored or sent (phase 10). */
  SITE_MODE: z.preprocess((v) => (typeof v === 'string' ? emptyToUndefined(v.trim().toLowerCase()) : v), z.enum(['winkel', 'etalage']).default('winkel')),
  NEXT_PUBLIC_SITE_URL: z.preprocess(emptyToUndefined, z.url().default('http://localhost:3000')),
  /**
   * Public address the images in mails are loaded from (phase 19). Not NEXT_PUBLIC_SITE_URL: on a preview that is behind
   * Vercel's Deployment Protection, and locally it is localhost, so a mail app gets a login page or nothing.
   */
  EMAIL_ASSET_URL: z.preprocess(emptyToUndefined, z.url().default('https://www.taper.be')),
  ADMIN_EMAILS: emailList,
  ADMIN_NOTIFY_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
  /** Receives the contact form (e.g. info@taper.be). Empty = ADMIN_NOTIFY_EMAIL. Decided 21 December 2026. */
  CONTACT_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
  TAPER_DATA_DIR: z.preprocess(emptyToUndefined, z.string().default('.data')),

  DATABASE_URL: optionalString,

  NEXT_PUBLIC_SUPABASE_URL: optionalString,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  SUPABASE_STORAGE_BUCKET: z.preprocess(emptyToUndefined, z.string().default('printbestanden')),

  PAYMENTS_MODE: z.preprocess(emptyToUndefined, z.enum(['mock', 'test', 'live']).default('mock')),
  MOLLIE_API_KEY: optionalString,

  EMAIL_MODE: z.preprocess(emptyToUndefined, z.enum(['mock', 'live']).default('mock')),
  RESEND_API_KEY: optionalString,
  EMAIL_FROM: z.preprocess(emptyToUndefined, z.string().default('Taper <bestellingen@taper.be>')),
  EMAIL_REPLY_TO: z.preprocess(emptyToUndefined, z.string().default('info@taper.be')),

  PRINT_MODE: z.preprocess(emptyToUndefined, z.enum(['mock', 'draft', 'live']).default('mock')),
  /** Which printer: gelato (default) or printumo. On production printumo also needs PRINTUMO_PRODUCTION=ja. An unknown value never stops the site. */
  PRINT_PARTNER: z.preprocess((v) => (typeof v === 'string' ? emptyToUndefined(v.trim().toLowerCase()) : v), z.enum(['gelato', 'printumo']).catch('gelato').default('gelato')),
  /** Outside production only a SANDBOX key: with an ordinary key every order at Printumo is real. */
  PRINTUMO_API_KEY: z.preprocess((v) => (typeof v === 'string' ? emptyToUndefined(v.trim()) : v), z.string().optional()),
  /** Martijn confirms that PRINTUMO_API_KEY is a sandbox key; only the exact value "true" counts. Must be empty on production. */
  PRINTUMO_SANDBOX: optionalString,
  /** The lock on production: only the exact value "ja", together with PRINT_PARTNER=printumo, sends new orders to Printumo. */
  PRINTUMO_PRODUCTION: optionalString,
  GELATO_API_KEY: optionalString,
  GELATO_WEBHOOK_SECRET: optionalString,
  PRINT_BLEED_MM: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(10).default(4)),

  AI_MODE: z.preprocess(emptyToUndefined, z.enum(['mock', 'live']).default('mock')),
  ANTHROPIC_API_KEY: optionalString,
  AI_MODEL: optionalString,
  AI_MAX_REQUESTS_PER_HOUR: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(10)),

  ANALYTICS_MODE: z.preprocess(emptyToUndefined, z.enum(['off', 'live']).default('off')),

  // Google Tag Manager + consent (phase 9). Invalid values never crash the site: tracking simply stays off.
  TRACKING_MODE: z.preprocess(emptyToUndefined, z.enum(['off', 'live']).catch('off').default('off')),
  NEXT_PUBLIC_GTM_ID: optionalString,
  NEXT_PUBLIC_CMP: optionalString,

  // Vercel system variables (set by Vercel itself, never by hand). Docs:
  // https://vercel.com/docs/environment-variables/system-environment-variables
  // https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation
  VERCEL: optionalString,
  VERCEL_ENV: optionalString,
  VERCEL_BRANCH_URL: optionalString,
  /** Protection Bypass for Automation: added to our webhook URLs on previews only (lib/webhooks.ts). Never logged. */
  VERCEL_AUTOMATION_BYPASS_SECRET: optionalString,
  APP_SECRET: optionalString,
  /** Vercel sends it along with the daily task (app/api/cron). Without it the task refuses. Never logged. */
  CRON_SECRET: optionalString,
});

export type RawEnv = z.infer<typeof schema>;

export type PaymentsMode = 'mock' | 'test' | 'live';
export type EmailMode = 'mock' | 'live';
export type PrintMode = 'mock' | 'draft' | 'live';
export type PrintPartner = 'gelato' | 'printumo';
export type AiMode = 'mock' | 'live';
export type AuthMode = 'mock' | 'live';
export type StorageMode = 'mock' | 'live';
export type DatabaseMode = 'pglite' | 'postgres';
export type Cmp = 'cookiebot' | 'cookiefirst';
export type SiteMode = 'winkel' | 'etalage';

/** GTM container ids look like GTM-AB12CDE. Strict, because the id ends up inside an inline script. */
export const GTM_ID_PATTERN = /^GTM-[A-Z0-9]{4,12}$/;

export interface Env extends RawEnv {
  /** Effective modes after applying the "no key = mock" rule. Use these, never the raw *_MODE. */
  modes: {
    /** etalage: the shop, database, mails, analytics and tracking are all off, whatever the other variables say. */
    site: SiteMode;
    shop: 'test' | 'live';
    payments: PaymentsMode;
    email: EmailMode;
    print: PrintMode;
    ai: AiMode;
    auth: AuthMode;
    storage: StorageMode;
    database: DatabaseMode;
    analytics: 'off' | 'live';
    /** Google Tag Manager: only `live` with TRACKING_MODE=live AND a valid NEXT_PUBLIC_GTM_ID. */
    tracking: 'off' | 'live';
  };
  /** The printer new orders go to. On Vercel production gelato, unless it is unlocked for printumo. `modes.print` is the mode of this printer. */
  printPartner: PrintPartner;
  /** Effective mode per printer: an existing order keeps talking to the printer it was sent to. */
  printModes: Record<PrintPartner, PrintMode>;
  /** Validated GTM container id (GTM-XXXXXXX) or null. */
  gtmId: string | null;
  /** Consent management platform loaded via GTM, for the "Cookie-instellingen" footer link. */
  cmp: Cmp | null;
  dataDir: string;
  /** Where the code runs (phase 12). `vercelEnv` is null outside Vercel. */
  platform: { vercel: boolean; vercelEnv: 'production' | 'preview' | 'development' | null };
  /**
   * The fake Mollie checkout (/dev/betaling) may be used: payments in mock mode, shop mode, and never on a Vercel
   * production deployment (taper.be). On a Vercel preview it is allowed, so the order flow can be tested without Mollie.
   */
  mockCheckoutAllowed: boolean;
  /** Human-readable warnings, e.g. "PAYMENTS_MODE=live maar MOLLIE_API_KEY ontbreekt". Never contain values. */
  warnings: string[];
}

/** Pure function so it can be unit tested with any input. */
export function parseEnv(input: Record<string, string | undefined>): Env {
  const result = schema.safeParse(input);
  if (!result.success) {
    // Only report variable names and the problem, never the received value.
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Ongeldige omgevingsvariabelen: ${problems}`);
  }
  const raw = result.data;
  const warnings: string[] = [];

  // Payments: a key must exist AND its prefix must match the mode (test_ for test, live_ for live).
  let payments: PaymentsMode = 'mock';
  if (raw.PAYMENTS_MODE !== 'mock') {
    const key = raw.MOLLIE_API_KEY;
    const expectedPrefix = raw.PAYMENTS_MODE === 'live' ? 'live_' : 'test_';
    if (!key) warnings.push(`PAYMENTS_MODE=${raw.PAYMENTS_MODE} maar MOLLIE_API_KEY ontbreekt: nepbetalingen.`);
    else if (!key.startsWith(expectedPrefix))
      warnings.push(`PAYMENTS_MODE=${raw.PAYMENTS_MODE} maar MOLLIE_API_KEY begint niet met ${expectedPrefix}: nepbetalingen.`);
    else payments = raw.PAYMENTS_MODE;
  }

  const email: EmailMode = raw.EMAIL_MODE === 'live' && raw.RESEND_API_KEY ? 'live' : 'mock';
  if (raw.EMAIL_MODE === 'live' && !raw.RESEND_API_KEY) warnings.push('EMAIL_MODE=live maar RESEND_API_KEY ontbreekt: mails naar de outbox.');

  // Printer (22 December 2026). On production Printumo needs two variables, so one mistake never switches the live shop.
  const production = raw.VERCEL_ENV === 'production';
  const unlocked = raw.PRINTUMO_PRODUCTION === 'ja';
  const sandboxOnProduction = production && !!raw.PRINTUMO_SANDBOX;
  const printPartner: PrintPartner = production && (!unlocked || sandboxOnProduction) ? 'gelato' : raw.PRINT_PARTNER;
  if (production && raw.PRINT_PARTNER === 'printumo' && !unlocked)
    warnings.push('PRINT_PARTNER=printumo maar PRINTUMO_PRODUCTION is niet exact "ja": de drukker op productie blijft Gelato.');
  if (sandboxOnProduction && (unlocked || raw.PRINT_PARTNER === 'printumo'))
    warnings.push('PRINTUMO_SANDBOX staat ingevuld op productie: Printumo wordt geweigerd en de drukker blijft Gelato. Maak PRINTUMO_SANDBOX leeg.');
  if (input.PRINT_PARTNER?.trim() && !['gelato', 'printumo'].includes(input.PRINT_PARTNER.trim().toLowerCase()))
    warnings.push('PRINT_PARTNER is niet gelato of printumo: de drukker is Gelato.');
  const sandboxConfirmed = raw.PRINTUMO_SANDBOX?.trim() === 'true';
  // Printumo has no drafts: an order is placed on the confirm button. Outside production only with a confirmed sandbox key.
  // On production this mode does not depend on PRINTUMO_PRODUCTION: after switching back to Gelato, orders already at
  // Printumo must stay traceable. Placing an order is guarded separately (printumoBlocked in lib/integrations/print).
  const printModes: Env['printModes'] = {
    gelato: raw.PRINT_MODE !== 'mock' && raw.GELATO_API_KEY ? raw.PRINT_MODE : 'mock',
    printumo: raw.PRINT_MODE !== 'mock' && raw.PRINTUMO_API_KEY && (production ? !sandboxOnProduction : sandboxConfirmed) ? raw.PRINT_MODE : 'mock',
  };
  const print = printModes[printPartner];
  if (printPartner === 'printumo') {
    if (raw.PRINT_MODE !== 'mock' && !raw.PRINTUMO_API_KEY) warnings.push(`PRINT_MODE=${raw.PRINT_MODE} maar PRINTUMO_API_KEY ontbreekt: dry-run.`);
    if (production && raw.PRINT_MODE !== 'live') warnings.push(`Productie met Printumo maar PRINT_MODE=${raw.PRINT_MODE}: bestellingen kunnen niet bevestigd worden.`);
    if (!production && raw.PRINT_MODE !== 'mock' && raw.PRINTUMO_API_KEY && !sandboxConfirmed)
      warnings.push('PRINTUMO_SANDBOX=true ontbreekt: dry-run. Zet dit alleen als PRINTUMO_API_KEY een sandbox-sleutel is.');
  } else if (raw.PRINT_MODE !== 'mock' && !raw.GELATO_API_KEY) warnings.push(`PRINT_MODE=${raw.PRINT_MODE} maar GELATO_API_KEY ontbreekt: dry-run.`);

  const ai: AiMode = raw.AI_MODE === 'live' && raw.ANTHROPIC_API_KEY && raw.AI_MODEL ? 'live' : 'mock';
  if (raw.AI_MODE === 'live' && !(raw.ANTHROPIC_API_KEY && raw.AI_MODEL))
    warnings.push('AI_MODE=live maar ANTHROPIC_API_KEY of AI_MODEL ontbreekt: sjabloonverhaal.');

  const auth: AuthMode = raw.NEXT_PUBLIC_SUPABASE_URL && raw.NEXT_PUBLIC_SUPABASE_ANON_KEY ? 'live' : 'mock';
  const storage: StorageMode = raw.NEXT_PUBLIC_SUPABASE_URL && raw.SUPABASE_SERVICE_ROLE_KEY ? 'live' : 'mock';
  const database: DatabaseMode = raw.DATABASE_URL ? 'postgres' : 'pglite';

  const site: SiteMode = raw.SITE_MODE;
  // SHOP_MODE=live only makes sense when real payments are possible, and never in the showcase.
  const shop = raw.SHOP_MODE === 'live' && payments === 'live' && site === 'winkel' ? 'live' : 'test';
  if (site === 'etalage' && raw.SHOP_MODE === 'live') warnings.push('SITE_MODE=etalage: SHOP_MODE=live wordt genegeerd, er wordt niets verkocht.');
  if (raw.SHOP_MODE === 'live' && payments !== 'live') warnings.push('SHOP_MODE=live maar betalingen zijn niet live: testbanner blijft staan.');

  const gtmId = raw.NEXT_PUBLIC_GTM_ID && GTM_ID_PATTERN.test(raw.NEXT_PUBLIC_GTM_ID) ? raw.NEXT_PUBLIC_GTM_ID : null;
  if (raw.NEXT_PUBLIC_GTM_ID && !gtmId) warnings.push('NEXT_PUBLIC_GTM_ID heeft niet de vorm GTM-XXXXXXX: tracking blijft uit.');
  if (input.TRACKING_MODE && !['off', 'live', ''].includes(input.TRACKING_MODE.trim()))
    warnings.push('TRACKING_MODE is niet off of live: tracking blijft uit.');
  const tracking = raw.TRACKING_MODE === 'live' && gtmId && site === 'winkel' ? 'live' : 'off';
  if (raw.TRACKING_MODE === 'live' && !gtmId) warnings.push('TRACKING_MODE=live maar NEXT_PUBLIC_GTM_ID ontbreekt of is ongeldig: geen Google Tag Manager.');
  const cmpRaw = raw.NEXT_PUBLIC_CMP?.trim().toLowerCase();
  const cmp: Cmp | null = cmpRaw === 'cookiebot' || cmpRaw === 'cookiefirst' ? cmpRaw : null;
  if (cmpRaw && !cmp) warnings.push('NEXT_PUBLIC_CMP is niet cookiebot of cookiefirst: geen link "Cookie-instellingen".');

  // Platform (phase 12). On Vercel there is no writable disk: the database, files and the app secret must come from
  // Supabase and the environment. In shop mode we warn here and the code refuses to fall back to .data/.
  const vercel = !!raw.VERCEL;
  const vercelEnv = raw.VERCEL_ENV === 'production' || raw.VERCEL_ENV === 'preview' || raw.VERCEL_ENV === 'development' ? raw.VERCEL_ENV : null;
  if (vercel && site === 'winkel') {
    if (database !== 'postgres') warnings.push('Op Vercel zonder DATABASE_URL: er is geen database (geen schijf voor PGlite).');
    if (storage !== 'live') warnings.push('Op Vercel zonder Supabase Storage (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY): printbestanden kunnen niet bewaard worden.');
    if (!raw.APP_SECRET || raw.APP_SECRET.length < 32) warnings.push('Op Vercel zonder APP_SECRET (min. 32 tekens): ondertekende links werken niet.');
    // Vercel only runs scheduled tasks on production.
    if (vercelEnv === 'production' && !raw.CRON_SECRET) warnings.push('Productie zonder CRON_SECRET: geplande cadeaubonmails vertrekken niet vanzelf.');
  }
  const assetHost = (() => {
    try {
      return new URL(raw.EMAIL_ASSET_URL).hostname;
    } catch {
      return '';
    }
  })();
  if (assetHost === 'localhost' || assetHost.endsWith('.vercel.app') || !raw.EMAIL_ASSET_URL.startsWith('https://'))
    warnings.push('EMAIL_ASSET_URL is geen publiek https-adres: het logo in de mails is dan niet zichtbaar.');
  // Buttons in mails use NEXT_PUBLIC_SITE_URL: on production that has to be the real address.
  if (vercelEnv === 'production' && site === 'winkel' && /^https?:\/\/(localhost|[^/]*\.vercel\.app)(:|\/|$)/.test(raw.NEXT_PUBLIC_SITE_URL))
    warnings.push('Productie met NEXT_PUBLIC_SITE_URL op localhost of vercel.app: de knoppen in de mails wijzen dan niet naar www.taper.be.');
  const mockCheckoutAllowed = payments === 'mock' && site === 'winkel' && vercelEnv !== 'production';
  if (payments === 'mock' && site === 'winkel' && vercelEnv === 'production')
    warnings.push('Productie op Vercel met nepbetalingen: bestellen is uitgeschakeld en /dev/betaling bestaat niet.');

  // On a preview without an explicit site URL, use the branch URL Vercel provides (links in mails, webhooks).
  const siteUrlFromVercel =
    !input.NEXT_PUBLIC_SITE_URL?.trim() && vercelEnv === 'preview' && raw.VERCEL_BRANCH_URL ? `https://${raw.VERCEL_BRANCH_URL}` : null;

  return {
    ...raw,
    ...(siteUrlFromVercel ? { NEXT_PUBLIC_SITE_URL: siteUrlFromVercel } : {}),
    platform: { vercel, vercelEnv },
    mockCheckoutAllowed,
    modes: { site, shop, payments, email, print, ai, auth, storage, database, analytics: site === 'etalage' ? 'off' : raw.ANALYTICS_MODE, tracking },
    printPartner,
    printModes,
    gtmId,
    cmp,
    dataDir: path.resolve(process.cwd(), raw.TAPER_DATA_DIR),
    warnings,
  };
}

let cached: Env | undefined;

/** Lazily parsed env for the running process. */
export function env(): Env {
  if (!cached) {
    cached = parseEnv(process.env);
    for (const w of cached.warnings) console.warn(`[env] ${w}`);
  }
  return cached;
}

/** For tests only. */
export function resetEnvCache() {
  cached = undefined;
}

/** True when the dev login button may be shown: never in production, never with Supabase keys, never on Vercel. */
export function devLoginAllowed(e: Env = env()): boolean {
  return e.modes.auth === 'mock' && e.NODE_ENV !== 'production' && !e.platform.vercel && !process.env.VERCEL;
}

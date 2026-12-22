import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against `next dev` on port 3100 with its own data dir (.data/e2e), all mocks.
 * Docs: https://playwright.dev/docs/test-configuration , https://playwright.dev/docs/test-webserver
 *
 * Browser: the default Playwright Chromium. In the dev container it is part of the image (PLAYWRIGHT_BROWSERS_PATH,
 * see .devcontainer/Dockerfile and README, "Tests"). PW_CHROMIUM_PATH optionally points to another Chromium.
 */

const PORT = 3100;
/** Second server for phase 9: Google Tag Manager on (test container id; requests to Google are blocked in the tests). */
const TRACKING_PORT = 3101;
/** Third server for phase 10: production build in showcase mode (SITE_MODE=etalage) with a read-only data folder. */
const ETALAGE_PORT = 3102;
/** Fourth server: Printumo as the printer, dry-run (22 December 2026). */
const PRINTUMO_PORT = 3103;
const ETALAGE_DATA = '.data/e2e-etalage';
const executablePath = process.env.PW_CHROMIUM_PATH;
const launchOptions = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', locale: 'nl-BE', launchOptions },
  projects: [
    { name: 'desktop', testIgnore: /(tracking|etalage|layout|printumo)\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'mobiel', testIgnore: /(tracking|etalage|layout|printumo)\.spec\.ts/, use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'etalage-desktop', testMatch: /(etalage|zone3-routes)\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions, baseURL: `http://localhost:${ETALAGE_PORT}` } },
    { name: 'etalage-mobiel', testMatch: /(etalage|zone3-routes)\.spec\.ts/, use: { ...devices['Pixel 7'], launchOptions, baseURL: `http://localhost:${ETALAGE_PORT}` } },
    // Phase 12: layout audit on 10 viewports in light and dark mode, plus screenshots (tests/e2e/layout.spec.ts).
    { name: 'layout', testMatch: /layout\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'tracking', testMatch: /tracking\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions, baseURL: `http://localhost:${TRACKING_PORT}` } },
    { name: 'printumo', testMatch: /printumo\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions, baseURL: `http://localhost:${PRINTUMO_PORT}` } },
  ],
  webServer: [
    {
      command: `npx tsx scripts/e2e-prepare.ts && npx next dev -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        TAPER_DATA_DIR: '.data/e2e',
        NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
        // Example mood photos (phase 13, lib/sfeer.ts): the blocks with photos are tested on this server; the showcase
        // server (production build) shows that without photos nothing appears.
        TAPER_SFEER_VOORBEELD: '1',
        ADMIN_NOTIFY_EMAIL: 'intern@taper.test',
        // Empty on purpose: the contact form falls back to ADMIN_NOTIFY_EMAIL (checked on Beheer → Systeem).
        CONTACT_EMAIL: '',
        ADMIN_EMAILS: 'beheer@taper.test',
        TRACKING_MODE: 'off',
        NEXT_PUBLIC_GTM_ID: '',
        NEXT_PUBLIC_CMP: '',
      },
    },
    {
      // Own data dir (PGlite is single-process) and own build folder (one `next dev` per folder).
      command: `npx tsx scripts/e2e-prepare.ts && npx next dev -p ${TRACKING_PORT}`,
      url: `http://localhost:${TRACKING_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        TAPER_DATA_DIR: '.data/e2e-tracking',
        TAPER_NEXT_DIST_DIR: '.next/e2e-tracking',
        NEXT_PUBLIC_SITE_URL: `http://localhost:${TRACKING_PORT}`,
        ADMIN_NOTIFY_EMAIL: 'intern@taper.test',
        ADMIN_EMAILS: 'beheer@taper.test',
        TRACKING_MODE: 'live',
        NEXT_PUBLIC_GTM_ID: 'GTM-TEST123',
        NEXT_PUBLIC_CMP: 'cookiebot',
      },
    },
    {
      command: `npx tsx scripts/e2e-prepare.ts && npx next dev -p ${PRINTUMO_PORT}`,
      url: `http://localhost:${PRINTUMO_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        TAPER_DATA_DIR: '.data/e2e-printumo',
        TAPER_NEXT_DIST_DIR: '.next/e2e-printumo',
        NEXT_PUBLIC_SITE_URL: `http://localhost:${PRINTUMO_PORT}`,
        ADMIN_NOTIFY_EMAIL: 'intern@taper.test',
        ADMIN_EMAILS: 'beheer@taper.test',
        PRINT_PARTNER: 'printumo',
        // Empty on purpose: always the dry-run, whatever .env.local says.
        PRINTUMO_API_KEY: '',
        TRACKING_MODE: 'off',
        NEXT_PUBLIC_GTM_ID: '',
        NEXT_PUBLIC_CMP: '',
      },
    },
    {
      // Like Vercel: a production build, no keys, and a data folder without write permission. ANALYTICS_MODE and
      // TRACKING_MODE are deliberately "live" here to prove that the showcase ignores them.
      command: `rm -rf ${ETALAGE_DATA} && mkdir -p ${ETALAGE_DATA} && chmod 555 ${ETALAGE_DATA} && npx next build && npx next start -p ${ETALAGE_PORT}`,
      url: `http://localhost:${ETALAGE_PORT}`,
      timeout: 400_000,
      reuseExistingServer: false,
      env: {
        SITE_MODE: 'etalage',
        SHOP_MODE: 'test',
        NEXT_PUBLIC_SITE_URL: `http://localhost:${ETALAGE_PORT}`,
        TAPER_DATA_DIR: ETALAGE_DATA,
        TAPER_NEXT_DIST_DIR: '.next/e2e-etalage',
        ANALYTICS_MODE: 'live',
        TRACKING_MODE: 'live',
        NEXT_PUBLIC_GTM_ID: 'GTM-TEST123',
        NEXT_PUBLIC_CMP: 'cookiebot',
        ADMIN_EMAILS: '',
        ADMIN_NOTIFY_EMAIL: '',
      },
    },
  ],
});

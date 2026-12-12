import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against `next dev` on port 3100 with its own data dir (.data/e2e), all mocks.
 * Docs: https://playwright.dev/docs/test-configuration , https://playwright.dev/docs/test-webserver
 *
 * Browser: the default Playwright Chromium. In the dev container the firewall blocks that download, so we
 * fall back to a Chromium headless shell from Playwright's own CDN (see README, "Tests") or PW_CHROMIUM_PATH.
 */
function chromiumPath(): string | undefined {
  if (process.env.PW_CHROMIUM_PATH) return process.env.PW_CHROMIUM_PATH;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  const defaults = fs.readdirSync(cache).filter((d) => /^chromium(_headless_shell)?-\d+$/.test(d));
  for (const d of defaults.sort().reverse()) {
    const p = path.join(cache, d, 'chrome-linux', 'headless_shell');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const PORT = 3100;
/** Second server for phase 9: Google Tag Manager on (test container id; requests to Google are blocked in the tests). */
const TRACKING_PORT = 3101;
const executablePath = process.platform === 'linux' ? chromiumPath() : undefined;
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
    { name: 'desktop', testIgnore: /tracking\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'mobiel', testIgnore: /tracking\.spec\.ts/, use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'tracking', testMatch: /tracking\.spec\.ts/, use: { ...devices['Desktop Chrome'], launchOptions, baseURL: `http://localhost:${TRACKING_PORT}` } },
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
        ADMIN_NOTIFY_EMAIL: 'intern@taper.test',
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
  ],
});

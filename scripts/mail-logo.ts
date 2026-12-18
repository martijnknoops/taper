/**
 * Makes the logo for the mails (phase 19): public/logo/taper-logo-mail.png, from the same SVG as the site header,
 * drawn by the Playwright browser (so exactly as on the site). Run again only when the logo changes:
 *   npx tsx scripts/mail-logo.ts
 * PNG and not SVG: many mail apps do not show SVG. On a yellow background (not transparent), the same yellow as the band
 * in the mail, so it also looks right in mail apps that change colours in dark mode. Twice the size it is shown at
 * (MAIL_LOGO in emails/Layout.tsx), so it stays sharp on phones and retina screens.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { MAIL_LOGO } from '@/emails/Layout';

const SVG = path.join(process.cwd(), 'public', 'logo', 'taper-logo-op-geel.svg');
const OUT = path.join(process.cwd(), 'public', MAIL_LOGO.path);
const SCALE = 2;

async function main() {
  const svg = fs.readFileSync(SVG, 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: MAIL_LOGO.width, height: MAIL_LOGO.height },
    deviceScaleFactor: SCALE,
  });
  await page.setContent(
    `<body style="margin:0"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" ` +
      `style="display:block;width:${MAIL_LOGO.width}px;height:${MAIL_LOGO.height}px"></body>`,
  );
  await page.locator('img').screenshot({ path: OUT });
  await browser.close();
  console.log(`✓ ${path.relative(process.cwd(), OUT)} (${MAIL_LOGO.width * SCALE} × ${MAIL_LOGO.height * SCALE} px)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

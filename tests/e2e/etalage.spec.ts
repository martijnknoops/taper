import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { HOME_HERO } from '../../lib/features';

/**
 * Phase 10: showcase mode. Runs against a PRODUCTION build (`next build` + `next start`, port 3102) with
 * SITE_MODE=etalage, no keys and a read-only data folder (.data/e2e-etalage, chmod 555), like Vercel.
 */

const DATA_DIR = path.join(process.cwd(), '.data', 'e2e-etalage');
const NOINDEX = 'noindex, nofollow';
const PAGES = ['/', '/maak', '/zone-2', '/cadeau', '/wedstrijden', '/over', '/vragen', '/voorwaarden', '/privacy', '/cookies', '/verzending-en-retour', '/je-route-exporteren', '/contact', '/formaten'];

/** Collects JavaScript errors, console errors, failed responses and every request that leaves the site. */
function watch(page: Page) {
  const problems: string[] = [];
  const external: string[] = [];
  const posts: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
  });
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:3102')) external.push(r.url());
    if (r.method() !== 'GET' && r.method() !== 'HEAD') posts.push(`${r.method()} ${r.url()}`);
  });
  return { problems, external, posts };
}

for (const p of PAGES) {
  test(`${p} laadt zonder fouten, met testbanner en noindex`, async ({ page }) => {
    const w = watch(page);
    const res = await page.goto(p);
    expect(res?.status()).toBe(200);
    expect(res?.headers()['x-robots-tag']).toBe(NOINDEX);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', NOINDEX);
    await expect(page.getByTestId('testbanner')).toContainText('Testversie: er wordt nog niets verkocht');
    // Analytics and Google Tag Manager stay off, even though ANALYTICS_MODE and TRACKING_MODE say "live" on this server.
    await expect(page.locator('#gtm-loader, #consent-default')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cookie-instellingen' })).toHaveCount(0);
    // No horizontal scrolling (also on mobile).
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.waitForLoadState('networkidle');
    expect(w.problems).toEqual([]);
    expect(w.external).toEqual([]);
    expect(w.posts).toEqual([]);
  });
}

test('geen wachtlijst meer, contactformulier vervangen door een korte tekst', async ({ page }) => {
  for (const p of ['/', '/zone-2', '/cadeau']) {
    await page.goto(p);
    await expect(page.getByRole('button', { name: 'Inschrijven' })).toHaveCount(0);
    await expect(page.locator('input[type="email"]')).toHaveCount(0);
    expect((await page.locator('body').innerText()).toLowerCase()).not.toContain('wachtlijst');
  }
  await page.goto('/wedstrijden');
  await expect(page.getByTestId('contact-binnenkort')).toHaveText('Contact opnemen kan binnenkort.');
  await expect(page.getByRole('button', { name: 'Versturen' })).toHaveCount(0);
  // Phase 18 changes nothing here: no gift card form, and the old text.
  await page.goto('/cadeau');
  await expect(page.getByText('De cadeaubon komt er binnenkort')).toBeVisible();
  await expect(page.getByTestId('cadeaubon-formulier')).toHaveCount(0);
  await page.goto('/contact');
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.locator('form')).toHaveCount(0);
});

test('editor: GPX in de browser, sjabloonverhaal zonder server, "Bestellen kan binnenkort"', async ({ page }) => {
  const w = watch(page);
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await expect(page.getByTestId('prijs')).toHaveText('€ 39');
  await expect(page.getByText('voorlopige prijs')).toBeVisible();
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await expect(page.getByTestId('prijs')).toHaveText('€ 69');

  await page.getByRole('button', { name: 'Stel een verhaal voor' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'standaardverhaal' })).toBeVisible();
  await expect(page.locator('#story')).not.toHaveValue('');

  const order = page.getByRole('button', { name: 'Bestellen kan binnenkort' });
  await expect(order).toBeDisabled();
  await expect(page.getByTestId('etalage-uitleg')).toContainText('bestellen nog niet');
  await expect(page.getByRole('button', { name: 'Bestellen', exact: true })).toHaveCount(0);

  await page.waitForLoadState('networkidle');
  expect(w.posts).toEqual([]); // nothing sent to the server: no story request, no file
  expect(w.external).toEqual([]);
  expect(w.problems).toEqual([]);
});

test('rechtstreekse POST-verzoeken worden geweigerd', async ({ request }) => {
  const posts: [string, Record<string, string>, string][] = [
    ['/api/webhooks/mollie', { 'content-type': 'application/x-www-form-urlencoded' }, 'id=tr_abc123'],
    ['/api/webhooks/gelato', { 'content-type': 'application/json' }, '{"orderId":"x"}'],
    ['/api/verhaal', { 'content-type': 'application/json' }, '{}'],
    ['/api/a', { 'content-type': 'text/plain' }, '/'],
    ['/dev/betaling/kies', { 'content-type': 'application/x-www-form-urlencoded' }, 'id=tr_mock_x&keuze=paid'],
    // Server actions (order, payment, waiting list, contact, admin) are POSTs with a Next-Action header to any page.
    ['/', { 'next-action': '7f00000000000000000000000000000000000000aa', 'content-type': 'text/plain;charset=UTF-8' }, '[{}]'],
    ['/maak', { 'next-action': '7f00000000000000000000000000000000000000bb', 'content-type': 'text/plain;charset=UTF-8' }, '[{}]'],
    ['/bestellen', { 'next-action': '7f00000000000000000000000000000000000000cc', 'content-type': 'text/plain;charset=UTF-8' }, '[{}]'],
    ['/wedstrijden', { 'next-action': '7f00000000000000000000000000000000000000dd', 'content-type': 'multipart/form-data; boundary=x' }, '--x--'],
    ['/zone-2', { 'next-action': '7f00000000000000000000000000000000000000ee', 'content-type': 'multipart/form-data; boundary=x' }, '--x--'],
    ['/bestelling/TP-2026-00001', { 'next-action': '7f00000000000000000000000000000000000000ff', 'content-type': 'multipart/form-data; boundary=x' }, '--x--'],
  ];
  for (const [url, headers, data] of posts) {
    const res = await request.post(url, { headers, data, maxRedirects: 0 });
    expect(res.status(), `POST ${url}`).toBe(404);
    expect(res.headers()['x-robots-tag']).toBe(NOINDEX);
  }
});

test('oude wachtlijstlinks sturen met 308 door naar de startpagina', async ({ request }) => {
  for (const url of ['/wachtlijst', '/wachtlijst/bevestig?token=abc', '/wachtlijst/afmelden?token=abc']) {
    const res = await request.get(url, { maxRedirects: 0 });
    expect(res.status(), url).toBe(308);
    expect(new URL(res.headers()['location']!, 'http://x').pathname).toBe('/');
    expect(res.headers()['location']).not.toContain('token');
  }
});

test('/beheer, /dev, bestelpagina\'s en de sitemap geven 404', async ({ request }) => {
  for (const url of [
    '/beheer',
    '/beheer/login',
    '/beheer/bestellingen',
    '/beheer/bestellingen/export',
    '/dev/betaling',
    '/dev/betaling?id=tr_mock_x',
    '/bestellen',
    '/bestelling/TP-2026-00001?t=abc',
    '/api/bestanden/x',
    '/sitemap.xml',
  ]) {
    const res = await request.get(url, { maxRedirects: 0 });
    expect(res.status(), url).toBe(404);
    expect(res.headers()['x-robots-tag']).toBe(NOINDEX);
  }
});

test('robots.txt staat crawlen toe, zonder sitemap; elk bestand heeft X-Robots-Tag', async ({ request, page }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  const txt = await robots.text();
  expect(txt).toMatch(/Allow: \/\s*$/m);
  expect(txt).not.toMatch(/Disallow/);
  expect(txt).not.toMatch(/Sitemap/i);
  expect(robots.headers()['x-robots-tag']).toBe(NOINDEX);

  await page.goto('/');
  const script = await page.locator('script[src*="/_next/static/"]').first().getAttribute('src');
  const css = await page.locator('link[rel="stylesheet"][href*="/_next/static/"]').first().getAttribute('href');
  for (const url of ['/opengraph-image', '/icon.svg', '/apple-icon.png', '/logo/taper-icoon-geel.svg', '/fonts/Inter-400.ttf', script!, css!]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
    expect(res.headers()['x-robots-tag'], url).toBe(NOINDEX);
  }
});

test('er wordt niets geschreven: de alleen-lezen datamap blijft leeg', async ({ page }) => {
  // After visiting everything once more, the data folder must still be empty: no database, no app-secret, no outbox.
  for (const p of PAGES) await page.goto(p);
  expect(fs.readdirSync(DATA_DIR)).toEqual([]);
  expect((fs.statSync(DATA_DIR).mode & 0o222) === 0).toBe(true); // still without write permission
});

test('fase 13: sfeerbeelden alleen waar er foto\'s zijn, nooit de testvoorbeelden; noindex blijft; llms.txt en sitemap 404', async ({ page, request }) => {
  for (const p of ['/', '/zone-2', '/formaten']) {
    await page.goto(p);
    // Never the example photos of the browser tests (public/sfeer/voorbeeld/, only with TAPER_SFEER_VOORBEELD in dev).
    expect(await page.content()).not.toContain('/sfeer/voorbeeld/');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', NOINDEX);
    // Structured data and canonical URL are there already, on the real domain.
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://www.taper.be${p === '/' ? '' : p}`);
  }
  // Homepage: the two HOME_MIX photos left and right of the poster, each with the AI caption; no separate home block.
  await page.goto('/');
  if (HOME_HERO === 'klassiek') {
    await expect(page.getByTestId('home-mix')).toHaveAttribute('aria-label', 'Taper aan de muur en een voorbeeldposter');
    expect(await page.getByTestId('home-mix').locator('[data-sfeer]').evaluateAll((els) => els.map((e) => e.getAttribute('data-sfeer')))).toEqual([
      'zone2-1-de-muur',
      'zone2-6-watersportbaan',
    ]);
    await expect(page.getByTestId('home-mix').getByTestId('ai-bijschrift')).toHaveCount(2);
  } else await expect(page.getByTestId('home-mix')).toHaveCount(0);
  await expect(page.getByTestId('sfeer-home')).toHaveCount(0);
  // No photos for formaten yet: no block at all (no grey boxes).
  await page.goto('/formaten');
  await expect(page.locator('[data-sfeer], [data-testid^="sfeer-"]')).toHaveCount(0);
  // Martijn's six photos in the /zone-2 gallery, in file name order, loaded from the processed files.
  await page.goto('/zone-2');
  const gallery = page.getByTestId('sfeer-zone2').locator('[data-sfeer]');
  await expect(gallery).toHaveCount(6);
  // Made with AI: a visible caption under every photo, not only in the alt text.
  await expect(page.getByTestId('sfeer-zone2').getByTestId('ai-bijschrift')).toHaveCount(6);
  await expect(page.getByTestId('sfeer-zone2').getByTestId('ai-bijschrift').first()).toHaveText('Impressie, gemaakt met AI');
  expect(await gallery.evaluateAll((ps) => ps.map((p) => p.getAttribute('data-sfeer')))).toEqual([
    'zone2-1-de-muur',
    'zone2-2-koppenberg',
    'zone2-3-oude-kwaremont',
    'zone2-4-scheldekaaien',
    'zone2-5-vesten-brugge',
    'zone2-6-watersportbaan',
  ]);
  const caption = page.getByTestId('sfeer-zone2').getByTestId('ai-bijschrift').first();
  await caption.scrollIntoViewIfNeeded();
  await expect(caption).toBeVisible();
  const first = gallery.first().locator('img');
  await first.scrollIntoViewIfNeeded();
  await expect.poll(() => first.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  expect(await first.getAttribute('srcset')).not.toMatch(/-(1600|2048)\.webp/);
  expect((await request.get('/llms.txt')).status()).toBe(404);
  expect((await request.get('/sitemap.xml')).status()).toBe(404);
  expect((await request.get('/robots.txt')).status()).toBe(200);
});

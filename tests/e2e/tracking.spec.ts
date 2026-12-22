import { expect, test, type Page } from '@playwright/test';
import { TRACKING_OUTBOX, linkFrom, uniqueEmail, waitForMail } from './helpers';

/**
 * Phase 9, part B. Runs against the second server (port 3101) with TRACKING_MODE=live, NEXT_PUBLIC_GTM_ID=GTM-TEST123
 * and NEXT_PUBLIC_CMP=cookiebot. Every request to Google is intercepted and aborted: the container is never loaded.
 */

const GOOGLE = /googletagmanager\.com|google-analytics\.com|googleadservices\.com|doubleclick\.net|facebook\.(net|com)/;

/** Blocks Google/Meta and returns the list of URLs the page tried to reach. */
async function blockTrackers(page: Page): Promise<string[]> {
  const attempts: string[] = [];
  await page.route(GOOGLE, (route) => {
    attempts.push(route.request().url());
    return route.abort();
  });
  return attempts;
}

/**
 * Keeps a copy of every dataLayer push in sessionStorage, so events from pages we already left can be checked
 * (e.g. add_payment_info right before the redirect to the payment page). Functions (eventCallback) are dropped.
 */
async function recordDataLayer(page: Page) {
  await page.addInitScript(() => {
    const log = () => JSON.parse(sessionStorage.getItem('dl-log') ?? '[]') as unknown[];
    const dl: unknown[] = [];
    const push = Array.prototype.push;
    (dl as unknown as { push: (...a: unknown[]) => number }).push = function (...items: unknown[]) {
      const copy = items.map((i) => (i && typeof i === 'object' && !Array.isArray(i) && !('length' in (i as object)) ? i : Array.from(i as ArrayLike<unknown>)));
      sessionStorage.setItem('dl-log', JSON.stringify([...log(), ...copy]));
      return push.apply(this, items);
    };
    (window as unknown as { dataLayer: unknown[] }).dataLayer = dl;
  });
}

const loggedEvents = async (page: Page) =>
  (await page.evaluate(() => JSON.parse(sessionStorage.getItem('dl-log') ?? '[]'))) as Record<string, unknown>[];
const currentEvents = async (page: Page) =>
  (await page.evaluate(() => ((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []).map((x) => JSON.parse(JSON.stringify(x))))) as Record<string, unknown>[];

/** Editor → own GPX → checkout form → fake Mollie page → choice. */
async function orderAndPay(page: Page, choice: 'Betaald' | 'Mislukt' | 'Verlopen' | 'Geannuleerd' | 'Terug zonder te kiezen') {
  const email = uniqueEmail('tracking');
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  await page.getByLabel('E-mailadres').fill(email);
  await page.locator('#billing\\.firstName').fill('Geheime');
  await page.locator('#billing\\.lastName').fill('Klant');
  await page.locator('#billing\\.street').fill('Verborgenstraat');
  await page.locator('#billing\\.houseNumber').fill('13');
  await page.locator('#billing\\.postalCode').fill('3500');
  await page.locator('#billing\\.city').fill('Hasselt');
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await page.getByRole('button', { name: choice, exact: true }).click();
  await expect(page.getByTestId('bestelstatus')).toBeVisible();
  return email;
}

test('consent-standaard staat vóór het GTM-script, met alle vier de signalen op denied', async ({ page }) => {
  const attempts = await blockTrackers(page);
  await page.goto('/');

  // In the HTML: the consent script comes first, then the GTM loader (which then injects gtm.js; GTM always inserts
  // that tag at the top of the document, so its DOM position says nothing about the execution order).
  const order = await page.evaluate(() => {
    const consent = document.getElementById('consent-default');
    const loader = document.getElementById('gtm-loader');
    const gtm = document.querySelector('script[src*="googletagmanager.com/gtm.js"]');
    const before = (a: Element | null, b: Element | null) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { consentBeforeLoader: before(consent, loader), gtmSrc: gtm?.getAttribute('src') ?? null };
  });
  expect(order).toEqual({ consentBeforeLoader: true, gtmSrc: 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123' });

  // In the dataLayer: the consent default is the very first entry, before the gtm.js start event.
  const dl = await page.evaluate(() => ((window as unknown as { dataLayer: unknown[] }).dataLayer ?? []).map((x) => (x && typeof x === 'object' && 'length' in (x as object) ? Array.from(x as ArrayLike<unknown>) : x)));
  expect(dl[0]).toEqual([
    'consent',
    'default',
    { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', security_storage: 'granted', wait_for_update: 500 },
  ]);
  const gtmStart = dl.findIndex((x) => (x as { event?: string })?.event === 'gtm.js');
  expect(gtmStart).toBeGreaterThan(0);

  // GTM tried to load, but the request was intercepted: nothing reached Google.
  await expect.poll(() => attempts.length).toBeGreaterThan(0);
  expect(attempts.every((u) => u.startsWith('https://www.googletagmanager.com/gtm.js?id=GTM-TEST123'))).toBe(true);
});

test('geen GTM op /beheer en /dev', async ({ page }) => {
  const attempts = await blockTrackers(page);
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellingen');
  for (const path of ['/beheer/bestellingen', '/beheer/instellingen', '/beheer/systeem', '/dev/betaling?id=tr_mock_bestaatniet']) {
    await page.goto(path);
    await expect(page.locator('#gtm-loader, #consent-default')).toHaveCount(0);
    expect(await page.evaluate(() => typeof (window as unknown as { dataLayer?: unknown }).dataLayer)).toBe('undefined');
  }
  expect(attempts).toEqual([]);
});

test('betaald: precies één purchase, ook na herladen, zonder persoonsgegevens of bestelcode', async ({ page, context }) => {
  await blockTrackers(page);
  await recordDataLayer(page);
  const email = await orderAndPay(page, 'Betaald');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');

  // The access code is moved out of the URL into an httpOnly cookie before anything else loads.
  expect(page.url()).not.toContain('t=');
  const cookie = (await context.cookies()).find((c) => c.name.startsWith('taper_bestelling_'));
  expect(cookie?.httpOnly).toBe(true);

  const number = (await page.getByText(/^Bestelling TP-/).textContent())!.replace('Bestelling ', '').trim();
  await expect.poll(async () => (await currentEvents(page)).filter((e) => e.event === 'purchase').length).toBe(1);
  const [purchase] = (await currentEvents(page)).filter((e) => e.event === 'purchase');
  expect(purchase!.ecommerce).toEqual({
    transaction_id: number,
    currency: 'EUR',
    value: 89,
    shipping: 0,
    items: [{ item_id: 'poster-30x40-zwart-mat', item_name: 'Poster 30 × 40 cm', item_brand: 'Taper', item_category: 'Poster', item_variant: 'Zwart hout, mat', price: 89, quantity: 1 }],
  });

  // The whole funnel was recorded, each event once, in order.
  const names = (await loggedEvents(page)).map((e) => e.event).filter((e) => typeof e === 'string' && !String(e).startsWith('gtm.'));
  expect(names).toEqual(['view_item', 'begin_checkout', 'add_shipping_info', 'add_payment_info', 'purchase']);

  // Nothing personal in anything that was pushed.
  const all = JSON.stringify(await loggedEvents(page));
  for (const secret of [email, '@', 'Geheime', 'Verborgenstraat', 'Hasselt', '3500', cookie!.value, 'trkpt']) expect(all).not.toContain(secret);

  // Reload (and a second visit via the mail link): no second purchase.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await page.waitForTimeout(500);
  expect((await currentEvents(page)).filter((e) => e.event === 'purchase')).toHaveLength(0);
  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging', 10_000, TRACKING_OUTBOX);
  await page.goto(linkFrom(mail.html, '/bestelling/'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await page.waitForTimeout(500);
  expect((await currentEvents(page)).filter((e) => e.event === 'purchase')).toHaveLength(0);
  expect((await loggedEvents(page)).filter((e) => e.event === 'purchase')).toHaveLength(1);
});

for (const [choice, status] of [
  ['Mislukt', 'betaling_mislukt'],
  ['Verlopen', 'verlopen'],
  ['Geannuleerd', 'geannuleerd'],
  ['Terug zonder te kiezen', 'wacht_op_betaling'],
] as const) {
  test(`geen purchase bij ${status}`, async ({ page }) => {
    await blockTrackers(page);
    await recordDataLayer(page);
    await orderAndPay(page, choice);
    await expect(page.getByTestId('bestelstatus')).toHaveAttribute('data-status', status);
    await page.waitForTimeout(1000);
    expect((await loggedEvents(page)).filter((e) => e.event === 'purchase')).toHaveLength(0);
  });
}

test('contactformulier geeft generate_lead, zonder gegevens van de bezoeker', async ({ page }) => {
  await blockTrackers(page);
  await recordDataLayer(page);
  const email = uniqueEmail('club');
  await page.goto('/wedstrijden');
  await page.getByLabel('Voornaam').fill('Geheime');
  await page.getByLabel('Familienaam').fill('Organisator');
  await page.getByLabel(/Wedstrijd of club/).last().fill('Testclub');
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Bericht').fill('Graag meer info.');
  await page.getByRole('button', { name: 'Versturen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'goed aangekomen' })).toBeVisible();
  await expect.poll(async () => (await loggedEvents(page)).filter((e) => e.event === 'generate_lead')).toEqual([{ event: 'generate_lead', lead_source: 'wedstrijden_en_clubs' }]);
  const all = JSON.stringify(await loggedEvents(page));
  for (const secret of [email, '@', 'Geheime', 'Testclub']) expect(all).not.toContain(secret);
});

test('footerlink "Cookie-instellingen" opent de banner van de CMP opnieuw', async ({ page }) => {
  await blockTrackers(page);
  // Stand-in for the Cookiebot script that GTM would load.
  await page.addInitScript(() => {
    (window as unknown as { Cookiebot: { renew: () => void } }).Cookiebot = { renew: () => document.body.setAttribute('data-renewed', 'ja') };
  });
  await page.goto('/');
  const link = page.getByRole('contentinfo').getByRole('button', { name: 'Cookie-instellingen' });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator('body')).toHaveAttribute('data-renewed', 'ja');
});

test('tracking aan: cookie- en privacypagina beschrijven Google, Meta en de cookiebanner', async ({ page }) => {
  await blockTrackers(page);
  await page.goto('/cookies');
  const main = page.locator('main');
  for (const s of ['Alleen met je toestemming', 'Google Analytics 4', 'Meta-pixel', 'Je keuze in de cookiebanner']) await expect(main).toContainText(s);
  await expect(page.getByTestId('alleen-noodzakelijk')).toHaveCount(0);
  await page.goto('/privacy');
  for (const s of ['Meten en adverteren (alleen met je toestemming)', 'Je cookiekeuze', 'Google en Meta']) await expect(page.locator('main')).toContainText(s);
});

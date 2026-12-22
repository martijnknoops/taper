import { expect, test } from '@playwright/test';

/**
 * Phase 9, part B, default server (port 3100): TRACKING_MODE=off and no NEXT_PUBLIC_GTM_ID.
 * Then no single request may go to Google Tag Manager, there is no dataLayer and no "Cookie-instellingen" link.
 */
test('tracking uit: geen enkele aanvraag naar googletagmanager.com, geen dataLayer, geen cookielink', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/googletagmanager\.com|google-analytics\.com|facebook\.(net|com)/.test(r.url())) requests.push(r.url());
  });
  for (const path of ['/', '/maak', '/zone-2', '/wedstrijden', '/cookies']) {
    await page.goto(path);
    await expect(page.locator('#gtm-loader, #consent-default')).toHaveCount(0);
    expect(await page.evaluate(() => typeof (window as unknown as { dataLayer?: unknown }).dataLayer)).toBe('undefined');
  }
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  expect(requests).toEqual([]);
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Cookie-instellingen' })).toHaveCount(0);
});

test('tracking uit: cookie- en privacypagina tonen alleen wat de site echt doet, geen Google, Meta of cookiebanner', async ({ page }) => {
  await page.goto('/cookies');
  const main = page.locator('main');
  await expect(page.getByTestId('alleen-noodzakelijk')).toContainText('taper.be zet alleen cookies die nodig zijn');
  for (const s of ['taper_bestelling_', 'taper_cadeaubon_', 'sb-…-auth-token', 'sessionStorage']) await expect(main).toContainText(s);
  expect(await main.innerText()).not.toMatch(/Google (Tag Manager|Analytics|Ads)|Meta-pixel|Cookie-instellingen|Alleen met je toestemming|keuze in de cookiebanner/);
  await page.goto('/privacy');
  const privacy = await page.locator('main').innerText();
  expect(privacy).not.toMatch(/Google|Meta|cookiebanner|cookiekeuze/i);
  expect(privacy).toContain('We zetten alleen cookies die nodig zijn om de site te laten werken');
});

test('tracking uit: geen enkel extern script of andere aanvraag buiten de eigen site, geen cookies voor bezoekers', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const external: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(origin) && !url.startsWith('data:') && !url.startsWith('blob:')) external.push(url);
  });
  for (const path of ['/', '/maak', '/zone-2', '/formaten', '/cadeau', '/vragen', '/over', '/contact', '/privacy', '/cookies', '/voorwaarden']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  expect(external).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

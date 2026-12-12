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

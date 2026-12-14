import { expect, test } from '@playwright/test';

/** Phase 12, part C: admin pages for the preview test (catalogue lookup, mails from the database, environment). */
test.skip(({ isMobile }) => isMobile, 'beheer alleen op desktop');

test.beforeEach(async ({ page }) => {
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen/);
});

test('Drukker: productcodes toont voorbeeldgegevens in nepmodus, per sleutel, ook liggend; geen order', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST') posts.push(r.url());
  });
  await page.getByRole('navigation', { name: 'Beheer' }).getByRole('link', { name: 'Drukker: productcodes' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Drukker: productcodes');
  await expect(page.getByTestId('catalogus-voorbeeld')).toContainText('verzonnen voorbeeldgegevens');
  await expect(page.getByTestId('productcodes')).toHaveCount(0);
  await page.getByRole('button', { name: 'Catalogus ophalen' }).click();
  await expect(page.getByTestId('catalogus-aantal')).toContainText('producten gelezen uit posters, framed-posters');
  const table = page.getByTestId('productcodes');
  await expect(table.locator('tr[data-sleutel]')).toHaveCount(32);
  await expect(table.locator('tr[data-sleutel="50x70-zijdeglans-eik-liggend"] li').first()).toHaveAttribute('data-kandidaat', 'voorbeeld_frame_50x70_natural-wood_zijdeglans_hor');
  await expect(table.locator('tr[data-sleutel="30x40-mat-geen-lijst"] li').first()).toHaveAttribute('data-kandidaat', 'voorbeeld_poster_30x40_mat_ver');
  // Only one catalogue chosen: fewer products.
  await page.getByRole('checkbox', { name: /framed-posters/ }).uncheck();
  await page.getByRole('button', { name: 'Opnieuw ophalen' }).click();
  await expect(page.getByTestId('catalogus-aantal')).toContainText('uit posters.');
  await expect(table.locator('tr[data-sleutel="30x40-mat-zwart"]')).toContainText('Geen kandidaat gevonden');
  expect(posts).toEqual([]);
});

test('Uitgaande mails: in nepmodus uitgelegd als bewaard in de database', async ({ page }) => {
  await page.goto('/beheer/mails');
  await expect(page.getByTestId('mails-nepmodus')).toContainText('bewaard in de database');
});

test('Systeem: omgeving, nep-betaalpagina en webhook-URL zonder geheimen', async ({ page }) => {
  await page.goto('/beheer/systeem');
  const box = page.getByTestId('omgeving');
  await expect(box).toContainText('Vercel: nee (lokaal)');
  await expect(box).toContainText('Nep-betaalpagina /dev/betaling: beschikbaar');
  await expect(box).toContainText('Bypass van Vercel in de webhook-URL: nee');
  await expect(box).toContainText('/api/webhooks/mollie');
});

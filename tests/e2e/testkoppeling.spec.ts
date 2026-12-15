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
  const count = page.getByTestId('catalogus-aantal');
  await expect(count).toContainText('posters: 8 producten in 1 aanvraag. Methode: zoeken met filters bij Gelato; filter op Formaat (2) en Papier (2)');
  await expect(count.locator('li').filter({ hasText: /^framed-posters:/ })).toContainText('framed-posters: 32 producten');
  await expect(count).toContainText('mounted-framed-posters: 128 producten');
  const table = page.getByTestId('productcodes');
  await expect(table.locator('tr[data-sleutel]')).toHaveCount(32);
  // Every row has exactly one exact candidate; framed ones come from the Ready-to-hang catalogue.
  for (const row of await table.locator('tr[data-sleutel]').all()) {
    await expect(row.locator('li[data-exact="1"]')).toHaveCount(1);
  }
  const eik = table.locator('tr[data-sleutel="50x70-zijdeglans-eik-liggend"] li').first();
  await expect(eik).toHaveAttribute('data-kandidaat', 'voorbeeld_mounted_500x700-mm_200-gsm-coated-silk_natural-wood_wood_activated_hor');
  await expect(eik).toContainText('200 gsm');
  await expect(eik).toContainText('Frame color: Natural wood');
  await expect(table.locator('tr[data-sleutel="30x40-mat-geen-lijst"] li').first()).toHaveAttribute(
    'data-kandidaat',
    'voorbeeld_poster_300x400-mm_200-gsm-uncoated_ver',
  );
  await expect(table.locator('tr[data-sleutel="30x40-mat-geen-lijst"] td').nth(1)).toHaveText('flat_300x400-mm-12x16-inch_200-gsm-80lb-uncoated_4-0_ver');
  await expect(table).not.toContainText(/30x40-inch|aluminium|deactivated|Dark wood/i);
  // Without the Ready-to-hang catalogue: only near misses, marked as such.
  await page.getByRole('checkbox', { name: /mounted-framed-posters/ }).uncheck();
  await page.getByRole('button', { name: 'Opnieuw ophalen' }).click();
  await expect(count).not.toContainText('mounted-framed-posters');
  await expect(table.locator('tr[data-sleutel="30x40-mat-zwart"]')).toContainText('Geen exacte match');
  await expect(table.locator('tr[data-sleutel="30x40-mat-zwart"]')).toContainText('ontbreekt: Ready-to-hang (catalogus mounted-framed-posters)');

  // Check of the filled-in codes: all 32 rows, no invented data in mock mode, nothing red.
  await page.getByRole('button', { name: 'Ingevulde codes controleren' }).click();
  const check = page.getByTestId('codecontrole');
  await expect(check.locator('tr[data-sleutel]')).toHaveCount(32);
  await expect(check.locator('tr[data-rood="1"]')).toHaveCount(0);
  await expect(page.getByTestId('codecontrole-samenvatting')).toContainText('32 konden niet nagegaan worden');
  await expect(check.locator('tr[data-sleutel="50x70-zijdeglans-geen-lijst-liggend"]')).toContainText('Nepmodus');
  await expect(check.locator('tr[data-sleutel="50x70-zijdeglans-geen-lijst-liggend"]')).toContainText('€ 15,27');
  await expect(check.locator('tr[data-sleutel="50x70-mat-eik-liggend"]')).toContainText('€ 63,15');
  await expect(check.locator('tr[data-sleutel="30x40-zijdeglans-wit"]')).toContainText('€ 31,02');
  await expect(check.locator('tr[data-sleutel="30x40-mat-zwart"]')).toContainText('frame_and_poster_mounted_product_frs_300x400-mm_frc_black');
  await expect(check).not.toContainText('30x40-inch');

  // Fallback: the example catalogue that answers 400 on filters is read without filters and filtered in code.
  await page.getByRole('button', { name: 'Catalogus ophalen' }).click();
  await page.getByRole('checkbox', { name: /voorbeeld-filterfout/ }).check();
  await page.getByRole('button', { name: 'Opnieuw ophalen' }).click();
  const fallback = count.locator('li[data-methode="zonder-filter-na-fout"]');
  await expect(fallback).toContainText('voorbeeld-filterfout: 8 producten (van 24 gelezen)');
  await expect(fallback).toContainText('filter gaf een fout: alle producten gelezen en in de code gefilterd');
  await fallback.locator('summary').click();
  await expect(fallback.getByTestId('gelato-fout')).toContainText('HTTP 400');
  await expect(fallback.getByTestId('gelato-fout')).toContainText('attributeFilters niet aanvaard');
  await expect(fallback.getByTestId('gelato-fout')).toContainText('"limit": 100');

  // Manual check of one code: read-only; in mock mode no invented data.
  await page.getByLabel('Product-UID').fill('flat_500x700-mm-20x28-inch_200-gsm-80lb-uncoated_4-0_ver');
  await page.getByRole('button', { name: 'Controleren', exact: true }).click();
  await expect(page.getByTestId('handmatige-controle')).toContainText('Product niet opgehaald: Nepmodus');
  await expect(page.getByTestId('handmatige-controle')).toContainText('flat_500x700-mm-20x28-inch_200-gsm-80lb-uncoated_4-0_ver');
  await page.getByLabel('Product-UID').fill('geen code!');
  await page.getByRole('button', { name: 'Controleren', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Dit lijkt geen product-UID' })).toBeVisible();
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

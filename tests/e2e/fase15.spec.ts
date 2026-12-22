import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Phase 15: sport choice in the editor, colour names, slogan and delivery time at checkout. */

/** The hilly test run with another type (or none); invented route, see scripts/make-fixtures.ts. */
const gpxWithType = (type: string | null) => ({
  name: 'tocht.gpx',
  mimeType: 'application/gpx+xml',
  buffer: Buffer.from(fs.readFileSync('tests/fixtures/heuvels.gpx', 'utf8').replace('<type>running</type>', type ? `<type>${type}</type>` : '')),
});
const sport = (page: Page, name: string) => page.getByTestId('sportkeuze').getByRole('button', { name, exact: true });
const poster = (page: Page) => page.getByTestId('poster-preview');
const story = (page: Page) => page.getByLabel('Verhaal op de poster', { exact: true });

test('wandeling: sport voorgeselecteerd, geen snelste km, en wisselen past cijfers en verhaal aan', async ({ page }) => {
  await page.goto('/maak');
  await expect(page.getByTestId('sportkeuze')).toHaveCount(0);
  await page.getByTestId('bestand').setInputFiles(gpxWithType('hiking'));
  await expect(sport(page, 'Wandelen')).toHaveAttribute('aria-pressed', 'true');
  await expect(poster(page)).toContainText('Zwaarste km');
  await expect(poster(page)).not.toContainText('Snelste km');
  await expect(poster(page)).not.toContainText('/km');
  await expect(story(page)).toHaveValue(/wandelde/);

  await sport(page, 'Lopen').click();
  await expect(poster(page)).toContainText('Snelste km');
  await expect(story(page)).toHaveValue(/snelste kilometer/);
  await sport(page, 'Fietsen').click();
  await expect(poster(page)).toContainText('km/u');
  await sport(page, 'Wandelen').click();
  await expect(poster(page)).not.toContainText('Snelste km');
});

test('sport niet herkend: niets voorgeselecteerd, en eerst kiezen voor je bestelt', async ({ page }) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles(gpxWithType(null));
  await expect(page.getByTestId('sportkeuze').getByRole('button')).toHaveText(['Wandelen', 'Lopen', 'Fietsen', 'Zwemmen']);
  await expect(page.getByTestId('sportkeuze').locator('[aria-pressed=true]')).toHaveCount(0);
  await expect(page.getByTestId('kies-sport')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bestellen' })).toBeDisabled();
  await sport(page, 'Wandelen').click();
  await expect(page.getByRole('button', { name: 'Bestellen' })).toBeEnabled();
});

test('zes kleuren met de nieuwe namen, en de nieuwe slogan', async ({ page }) => {
  await page.goto('/maak');
  const styles = page.getByRole('group', { name: 'Stijl' });
  for (const name of ['Krijtwit', 'Nachtblauw', 'Kobalt', 'Bosgroen', 'Perzik', 'Antraciet']) await expect(styles.getByRole('button', { name })).toBeVisible();
  await styles.getByRole('button', { name: 'Antraciet' }).click();
  await expect(poster(page).locator('svg rect').first()).toHaveAttribute('fill', '#2b2d31');
  for (const path of ['/', '/over']) {
    await page.goto(path);
    await expect(page.locator('body')).toContainText('Elke kilometer verdient een plek.');
    await expect(page.locator('body')).not.toContainText('Rust is ook training');
  }
});

async function toCheckout(page: Page) {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(poster(page)).toContainText('50:00');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
}

test('bestellen: de verwachte levering verschijnt zodra land en postcode bekend zijn', async ({ page }) => {
  await toCheckout(page);
  const line = page.getByTestId('levertijd');
  // Without an address: the general delivery time (lib/delivery.ts, decided 21 December 2026).
  await expect(line).toHaveText('Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.');
  await page.locator('#billing\\.postalCode').fill('3500');
  await expect(line).toHaveText(/^Verwachte levering: tussen \d{1,2} [a-z]+ \d{4} en \d{1,2} [a-z]+ \d{4}$/);
  // A Belgian postal code with the Netherlands is not complete: no date, only the general wording again.
  await page.locator('#billing\\.country').selectOption('NL');
  await expect(line).toHaveText('Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.');
});

test('bestellen: faalt de offerte, dan geen verzonnen datum maar de algemene termijn, en je kan gewoon verder', async ({ page }) => {
  await toCheckout(page);
  const answered = page.waitForResponse('**/api/levertijd');
  // 9999: the mock printer answers with an error.
  await page.locator('#billing\\.postalCode').fill('9999');
  expect(await (await answered).json()).toEqual({ estimate: null });
  await expect(page.getByTestId('levertijd')).toHaveText('Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.');
  await expect(page.getByRole('button', { name: /Betalen/ })).toBeEnabled();
});

test('beheer: levertijden opvragen toont minimum en maximum per product en land', async ({ page, isMobile }) => {
  test.skip(isMobile, 'beheer alleen op desktop');
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen/);
  await page.goto('/beheer/drukker');
  await page.getByRole('button', { name: 'Levertijden opvragen' }).click();
  await expect(page.getByTestId('levertijden-samenvatting')).toContainText('minimaal 4 en maximaal 7 dagen');
  await expect(page.getByTestId('levertijden').locator('tbody tr')).toHaveCount(8);
  await page.getByTestId('levertijden').screenshot({ path: 'test-results/levertijden.png' });
});

import { expect, test, type Page } from '@playwright/test';

// Own address, so the attempts here do not count for other tests (rate limit per visitor).
test.use({ extraHTTPHeaders: { 'x-forwarded-for': `198.18.1.${1 + Math.floor(Math.random() * 250)}` } });

async function requestCode(page: Page, email: string) {
  await page.goto('/beheer/login');
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByRole('button', { name: 'Stuur me een inlogcode' }).click();
  await expect(page.getByRole('status')).toContainText('de code uit je mail');
}

async function enterCode(page: Page, code: string) {
  await page.getByLabel('De code uit je mail').fill(code);
  await page.getByRole('button', { name: 'Inloggen' }).click();
}

const alert = (page: Page) => page.locator('p[role="alert"]');

test('een foute code geeft een melding, de juiste code logt in', async ({ page }) => {
  await requestCode(page, 'beheer@taper.test');
  await enterCode(page, '0000 0000');
  await expect(alert(page)).toContainText('Deze code klopt niet');
  await expect(page).toHaveURL(/\/beheer\/login$/);

  await page.getByRole('button', { name: 'Stuur een nieuwe code' }).click();
  await expect(alert(page)).toHaveCount(0);

  await enterCode(page, '123 456');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellingen');
  expect(page.url()).not.toContain('123456');
});

test('een adres buiten ADMIN_EMAILS komt er niet in, ook niet met de juiste code', async ({ page }) => {
  await requestCode(page, 'vreemd@voorbeeld.test');
  await enterCode(page, '123456');
  await expect(alert(page)).toContainText('Deze code klopt niet');
  await page.goto('/beheer/bestellingen');
  await expect(page).toHaveURL(/\/beheer\/login$/);
});

test('terug naar een ander e-mailadres', async ({ page }) => {
  await requestCode(page, 'vreemd@voorbeeld.test');
  await page.getByRole('button', { name: 'Ander e-mailadres gebruiken' }).click();
  await expect(page.getByLabel('E-mailadres')).toBeVisible();
});

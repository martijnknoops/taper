import { expect, test } from '@playwright/test';
import { linkFrom, outbox, uniqueEmail, waitForMail } from './helpers';

const PAGES: [string, RegExp][] = [
  ['/', /Jouw race, aan de muur/],
  ['/maak', /Maak je poster/],
  ['/zone-2', /Zone 2/],
  ['/cadeau', /Geef iemand zijn race cadeau/],
  ['/wedstrijden', /finisherposter/],
  ['/over', /Over Taper/],
  ['/vragen', /Vragen/],
];

for (const [path, heading] of PAGES) {
  test(`pagina ${path} laadt zonder fouten`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await expect(page.getByTestId('testbanner')).toBeVisible();
    // Never a horizontal scrollbar, also on mobile.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test('navigatie via het hoofdmenu werkt met het toetsenbord', async ({ page, isMobile }) => {
  test.skip(isMobile, 'toetsenbordtest alleen op desktop');
  await page.goto('/');
  const link = page.getByRole('navigation', { name: 'Hoofdmenu' }).getByRole('link', { name: 'Zone 2' });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/zone-2$/);
  await expect(link).toHaveAttribute('aria-current', 'page');
});

test('geen verzonnen claims: geen reviews, sterren of klantenaantallen', async ({ page }) => {
  await page.goto('/');
  const body = (await page.locator('body').innerText()).toLowerCase();
  for (const word of ['review', 'sterren', 'trustpilot', 'tevreden klanten', 'best verkocht']) expect(body).not.toContain(word);
});

test('wachtlijst: inschrijven, mail in de outbox, bevestigen via de link', async ({ page }) => {
  const email = uniqueEmail('wachtlijst');
  await page.goto('/zone-2');
  const box = page.getByTestId('wachtlijst-zone-2');
  await box.getByLabel('E-mailadres').fill(email);
  await box.getByRole('button', { name: 'Inschrijven' }).click();
  await expect(box.getByRole('status')).toContainText('check je mailbox');

  const mail = await waitForMail((m) => m.to === email && m.type === 'wachtlijst_bevestiging');
  expect(mail.text.toLowerCase()).toContain('afmelden');
  const confirmUrl = linkFrom(mail.html, '/wachtlijst/bevestig?token=');
  linkFrom(mail.html, '/wachtlijst/afmelden?token='); // afmeldlink staat in de mail

  await page.goto(confirmUrl);
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole('button', { name: 'Ja, schrijf me in' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je staat op de lijst');
});

test('wachtlijst: ongeldig adres geeft een foutmelding', async ({ page }) => {
  await page.goto('/');
  const box = page.getByTestId('wachtlijst-home');
  await box.getByLabel('E-mailadres').fill('geen-adres');
  await box.getByRole('button', { name: 'Inschrijven' }).click();
  await expect(box.getByRole('alert')).toContainText('geldig e-mailadres');
});

test('contactformulier voor wedstrijden: interne mail, geen automatisch antwoord', async ({ page }) => {
  const email = uniqueEmail('organisator');
  await page.goto('/wedstrijden');
  await page.getByLabel('Je naam').fill('Test Organisator');
  await page.getByLabel('Wedstrijd of club').fill('Voorbeeldloop');
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Bericht').fill('Graag meer info.');
  await page.getByRole('button', { name: 'Neem contact op' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'goed aangekomen' })).toBeVisible();
  const mail = await waitForMail((m) => m.type === 'contact_intern' && m.text.includes(email));
  expect(mail.to).toBe('intern@taper.test');
  expect(outbox().some((m) => m.to === email)).toBe(false);
});

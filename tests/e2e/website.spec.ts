import { expect, test } from '@playwright/test';
import { uniqueEmail, waitForMail } from './helpers';

const PAGES: [string, RegExp][] = [
  ['/', /Jouw race, aan de muur/],
  ['/maak', /Maak je poster/],
  ['/zone-2', /Zone 2/],
  ['/cadeau', /Geef iemand zijn race cadeau/],
  ['/wedstrijden', /Je wedstrijd op een poster/],
  ['/over', /Over Taper/],
  ['/vragen', /Veelgestelde vragen/],
  ['/je-route-exporteren', /Zo haal je je route uit je app/],
  ['/contact', /Contact/],
  ['/formaten', /Formaten, papier en lijsten/],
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

test('de wachtlijst bestaat niet meer: /wachtlijst en oude links sturen met 308 door naar de startpagina', async ({ page, request }) => {
  for (const url of ['/wachtlijst', '/wachtlijst/bevestig?token=abc', '/wachtlijst/afmelden?token=abc']) {
    const res = await request.get(url, { maxRedirects: 0 });
    expect(res.status(), url).toBe(308);
    expect(new URL(res.headers()['location']!, 'http://x').pathname + new URL(res.headers()['location']!, 'http://x').search).toBe('/');
  }
  await page.goto('/wachtlijst/bevestig?token=abc');
  await expect(page).toHaveURL(/\/$/);
  for (const p of ['/', '/zone-2', '/cadeau']) {
    await page.goto(p);
    await expect(page.getByRole('button', { name: 'Inschrijven' })).toHaveCount(0);
    const body = (await page.locator('body').innerText()).toLowerCase();
    expect(body).not.toContain('wachtlijst');
    expect(body).not.toContain('sok');
  }
});

test('contactformulier voor wedstrijden: interne mail en een kopie naar de afzender', async ({ page }) => {
  const email = uniqueEmail('organisator');
  await page.goto('/wedstrijden');
  await page.getByLabel('Voornaam').fill('Test');
  await page.getByLabel('Familienaam').fill('Organisator');
  await page.getByLabel(/Wedstrijd of club/).last().fill('Voorbeeldloop');
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Bericht').fill('Graag meer info.');
  await page.getByRole('button', { name: 'Versturen' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'goed aangekomen' })).toBeVisible();
  const mail = await waitForMail((m) => m.type === 'contact_intern' && m.text.includes(email));
  expect(mail.to).toBe('intern@taper.test');
  expect((await waitForMail((m) => m.to === email)).type).toBe('contact_bevestiging');
});

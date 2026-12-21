import { expect, test, type Page } from '@playwright/test';
import { waitForMail } from './helpers';

async function login(page: Page) {
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellingen');
}

async function openSeedOrder(page: Page, status: string) {
  await page.goto(`/beheer/bestellingen?status=${status}`);
  const link = page.getByTestId('bestellingen').getByRole('link').first();
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/TP-\d{4}-\d{5}/);
}

test.describe('zonder login', () => {
  for (const path of ['/beheer', '/beheer/bestellingen', '/beheer/mails', '/beheer/contact', '/beheer/systeem']) {
    test(`${path} stuurt door naar de login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/beheer\/login$/);
      await expect(page.getByRole('button', { name: 'Dev-login' })).toBeVisible();
    });
  }

  test('exports geven 401 zonder login', async ({ request }) => {
    for (const path of ['/beheer/bestellingen/export', '/beheer/contact/export']) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(401);
    }
  });

  test('een vervalste sessiecookie geeft geen toegang', async ({ page, context }) => {
    await context.addCookies([{ name: 'taper_dev_session', value: 'YmVoZWVyQHRhcGVyLnRlc3R8OTk5OTk5OTk5OQ.vervalst', url: 'http://localhost:3100' }]);
    await page.goto('/beheer/bestellingen');
    await expect(page).toHaveURL(/\/beheer\/login$/);
  });
});

test.describe('met dev-login', () => {
  // These tests change the seed orders; on the second (mobile) run the seed state is gone, so desktop only.
  test.skip(({ isMobile }) => isMobile, 'wijzigt seed-data; alleen op desktop');
  test('lijst met aantallen per status, zoeken en filteren', async ({ page }) => {
    await login(page);
    await expect(page.getByTestId('beheerder')).toHaveText('beheer@taper.test');
    const counts = page.getByTestId('aantallen');
    for (const s of ['concept', 'betaald', 'verzonden', 'drukker_onzeker', 'terugbetaald']) await expect(counts.locator(`[data-status=${s}]`)).toBeVisible();

    await page.getByLabel('Zoeken').fill('testklant3@');
    await page.getByRole('button', { name: 'Filter' }).click();
    await expect(page.getByTestId('bestellingen').locator('tbody tr')).toHaveCount(1);

    await page.goto('/beheer/bestellingen?status=verzonden');
    await expect(page.getByTestId('bestellingen').locator('tbody tr').first()).toContainText('Verzonden');
    await page.goto('/beheer/bestellingen?from=2030-01-01');
    await expect(page.getByTestId('bestellingen')).toContainText('Geen bestellingen gevonden');
  });

  test('CSV-export van bestellingen', async ({ page }) => {
    await login(page);
    const res = await page.request.get('/beheer/bestellingen/export?status=betaald');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/csv');
    const body = await res.text();
    expect(body).toContain('bestelnummer;datum;status');
    expect(body).toContain('Betaald');
  });

  test('detail: notitie, status met reden, track-en-trace en verzonden-mail', async ({ page }) => {
    await login(page);
    await openSeedOrder(page, 'in_productie');
    const orderNumber = (await page.getByRole('heading', { level: 1 }).innerText()).trim();

    await page.getByLabel('Notitie').fill('Testnotitie: klant belde.');
    await page.getByRole('button', { name: 'Notitie toevoegen' }).click();
    await expect(page.getByTestId('tijdlijn')).toContainText('Testnotitie: klant belde.');
    await expect(page.getByTestId('tijdlijn')).toContainText('beheer:beheer@taper.test');

    await page.getByLabel('Link').fill('https://example.test/track/ABC');
    await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Track-en-trace opgeslagen' })).toBeVisible();

    // Zonder reden lukt een statuswijziging niet (server controleert ook).
    await page.getByLabel('Nieuwe status').selectOption('verzonden');
    await page.getByLabel('Reden (verplicht)', { exact: true }).fill('Pakket opgehaald door de vervoerder');
    await page.getByRole('button', { name: 'Status opslaan' }).click();
    await expect(page.locator('[data-status=verzonden]').first()).toBeVisible();
    const mail = await waitForMail((m) => m.type === 'verzonden' && m.subject.includes(orderNumber));
    expect(mail.html).toContain('https://example.test/track/ABC');
    await expect(page.getByTestId('tijdlijn')).toContainText('in_productie → verzonden: Pakket opgehaald door de vervoerder');
  });

  test('betaald zetten kan niet manueel', async ({ page }) => {
    await login(page);
    await openSeedOrder(page, 'wacht_op_betaling');
    const options = await page.getByLabel('Nieuwe status').locator('option').allInnerTexts();
    expect(options.join()).not.toContain('Betaald');
  });

  test('annuleren vraagt een reden en een bevestiging', async ({ page }) => {
    await login(page);
    await openSeedOrder(page, 'printbestand_klaar');
    await page.locator('#cancel-reason').fill('Klant wil toch geen poster');
    await page.getByRole('button', { name: 'Bestelling annuleren' }).click();
    // Zonder bevestigingsvinkje blokkeert het formulier.
    await expect(page.locator('[data-status=printbestand_klaar]').first()).toBeVisible();
    await page.getByLabel('Ja, annuleer deze bestelling').check();
    await page.getByRole('button', { name: 'Bestelling annuleren' }).click();
    await expect(page.locator('[data-status=geannuleerd]').first()).toBeVisible();
    await expect(page.getByTestId('tijdlijn')).toContainText('printbestand_klaar → geannuleerd: Klant wil toch geen poster');
    await expect(page.getByText('Terugbetalen gebeurt in het Mollie-dashboard')).toBeVisible();
  });

  test('mail opnieuw versturen staat in de tijdlijn', async ({ page }) => {
    await login(page);
    await openSeedOrder(page, 'betaald');
    await page.getByRole('button', { name: 'Opnieuw versturen' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Mail opnieuw verstuurd' })).toBeVisible();
    await expect(page.getByTestId('tijdlijn')).toContainText('Mail opnieuw verstuurd: bestelbevestiging');
  });

  test('uitgaande mails met voorbeeldweergave', async ({ page }) => {
    await login(page);
    await page.goto('/beheer/mails');
    await expect(page.getByText('Nepmodus')).toBeVisible();
    await page.getByTestId('mails').getByRole('link', { name: 'Bekijk' }).first().click();
    await expect(page.locator('iframe[title="Voorbeeld van de mail"]')).toBeVisible();
    await expect(page.getByTestId('platte-tekst')).not.toBeEmpty();
  });

  test('contactaanvragen met export; geen wachtlijst meer in het menu', async ({ page }) => {
    await login(page);
    await expect(page.getByRole('link', { name: 'Wachtlijst' })).toHaveCount(0);
    await page.goto('/beheer/contact');
    await expect(page.getByTestId('contact')).toContainText('Voorbeeldloop vzw');
    const csv = await (await page.request.get('/beheer/contact/export')).text();
    expect(csv).toContain('Voorbeeldloop vzw');
  });

  test('systeem toont de modi zonder sleutelwaarden', async ({ page }) => {
    await login(page);
    await page.goto('/beheer/systeem');
    await expect(page.getByTestId('modi')).toContainText('mock');
    // Locally (e2e) there is no DATABASE_URL: the page says which database is used, never a URL or password.
    await expect(page.getByTestId('database-host')).toHaveText('Database: lokale PGlite in .data/ (geen DATABASE_URL)');
    await expect(page.getByTestId('supabase-project')).toContainText('Supabase-project (login en bestanden): geen');
    // Mail recipients (21 December 2026): no CONTACT_EMAIL in e2e, so the contact form falls back.
    await expect(page.getByTestId('ontvanger-intern')).toHaveText('Interne meldingen: intern@taper.test');
    await expect(page.getByTestId('ontvanger-contact')).toHaveText(
      'Contactformulier: terugval op interne meldingen (intern@taper.test)',
    );
  });

  test('uitloggen', async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: 'Uitloggen' }).click();
    await expect(page).toHaveURL(/\/beheer\/login$/);
    await page.goto('/beheer/bestellingen');
    await expect(page).toHaveURL(/\/beheer\/login$/);
  });
});

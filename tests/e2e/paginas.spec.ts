import { expect, test } from '@playwright/test';

/** Phase 12, part A: new and reworked pages, footer, TODO markers. */

const ALL = ['/', '/maak', '/zone-2', '/cadeau', '/formaten', '/je-route-exporteren', '/vragen', '/verzending-en-retour', '/contact', '/over', '/wedstrijden', '/voorwaarden', '/privacy', '/cookies'];

test('footer in drie groepen met de juiste links', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer');
  const groups: [string, string[]][] = [
    ['Shop', ['Maak je poster', 'Zone 2', 'Cadeau', 'Formaten']],
    ['Hulp', ['Route exporteren', 'Vragen', 'Levering en retour', 'Contact']],
    ['Taper', ['Over mij', 'Wedstrijden', 'Voorwaarden', 'Privacy', 'Cookies']],
  ];
  for (const [name, links] of groups) {
    const nav = footer.getByRole('navigation', { name });
    await expect(nav.getByRole('heading', { name })).toBeVisible();
    await expect(nav.getByRole('link')).toHaveText(links);
  }
});

test('elke footerlink werkt (200)', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page.locator('footer nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);
});

test('editor linkt bij de upload naar de exportpagina', async ({ page }) => {
  await page.goto('/maak');
  await page.getByRole('link', { name: 'Hoe krijg ik mijn bestand?' }).click();
  await expect(page).toHaveURL(/\/je-route-exporteren$/);
  await expect(page.getByTestId('laatst-gecontroleerd')).toContainText('Laatst gecontroleerd op');
  await expect(page.getByRole('heading', { name: 'Strava', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Garmin Connect', exact: true })).toBeVisible();
  // No logos of Strava or Garmin.
  await expect(page.locator('main img')).toHaveCount(0);
});

test('vragen linken naar de exportpagina', async ({ page }) => {
  await page.goto('/vragen');
  await page.getByText('Welke bestanden kan ik gebruiken?').click();
  await expect(page.getByRole('link', { name: 'zo haal je je route uit je app' })).toBeVisible();
});

test('onbekende gegevens staan zichtbaar als [in te vullen], nergens een kale TODO', async ({ page }) => {
  for (const p of ALL) {
    await page.goto(p);
    const text = await page.locator('body').innerText();
    expect(text, p).not.toMatch(/\bTODO\b/);
  }
  await page.goto('/contact');
  await expect(page.getByTestId('contact-mail').getByRole('link', { name: 'info@taper.be' })).toHaveAttribute('href', 'mailto:info@taper.be');
  const gegevens = page.getByTestId('bedrijfsgegevens');
  await expect(gegevens.locator('[data-todo]')).toHaveCount(0);
  for (const what of [
    'Taper (martijnknoops.be BV)',
    'Elf-Septemberlaan 54, 3660 Oudsbergen',
    '0671.734.797',
    'BE0671.734.797',
    'Ondernemingsrechtbank: Ondernemingsrechtbank Antwerpen, afdeling Hasselt',
  ])
    await expect(gegevens).toContainText(what);
  await expect(gegevens.getByRole('link', { name: '0032475916609' })).toHaveAttribute('href', 'tel:+32475916609');
  await expect(page.getByRole('link', { name: 'pagina voor wedstrijden' })).toHaveAttribute('href', '/wedstrijden');
});

test('Over mij: ik-vorm, vier delen, plaats voor een foto', async ({ page }) => {
  await page.goto('/over');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Over mij');
  for (const h of ['Wie ik ben', 'Waarom ik loop of fiets', 'Waarom Taper', 'Wat je van mij mag verwachten'])
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
  await expect(page.getByText(/De taper is de periode voor een wedstrijd/)).toBeVisible();
  await expect(page.getByTestId('foto-plaats')).toContainText('[in te vullen: foto van Martijn]');
});

test('privacybeleid: ontvangers per dienst, doorgifte, klacht bij de GBA, geen wachtlijst', async ({ page }) => {
  await page.goto('/privacy');
  const main = page.locator('main');
  for (const s of ['Mollie', 'Gelato', 'Resend', 'Supabase', 'Vercel', 'Anthropic', 'Doorgifte buiten de Europese Unie', 'Gegevensbeschermingsautoriteit'])
    await expect(main).toContainText(s);
  expect((await main.innerText()).toLowerCase()).not.toContain('wachtlijst');
});

test('levering, retour en garantie: geen herroepingsrecht, wel garantie en een nieuwe poster', async ({ page }) => {
  await page.goto('/verzending-en-retour');
  const main = page.locator('main');
  await expect(main).toContainText('herroepingsrecht');
  await expect(main).toContainText('wettelijke garantie');
  await expect(main).toContainText('gratis een nieuwe poster');
  await expect(main.locator('[data-todo]').filter({ hasText: 'aantal dagen na levering' })).toBeVisible();
});

test('formaten tonen de echte prijzen en lijsten uit lib/pricing.ts', async ({ page }) => {
  await page.goto('/formaten');
  await expect(page.getByTestId('prijstabel')).toContainText('€ 45');
  for (const s of ['Zwart hout', 'Naturel hout', 'Wit hout', 'staand of liggend']) await expect(page.locator('main')).toContainText(s);
});

test('prijsopdracht 14 december: meerprijs van een lijst, geen meerprijs voor zijdeglans, geen digitale versie', async ({ page }) => {
  for (const path of ['/formaten', '/zone-2']) {
    await page.goto(path);
    const main = page.locator('main');
    for (const s of ['€ 45', '€ 55', '€ 89', '€ 149', '+ € 44', '+ € 94', 'Groot formaat, klaar om op te hangen.']) await expect(main, path).toContainText(s);
    const text = (await main.innerText()).replace(/\s+/g, ' ');
    expect(text, path).not.toMatch(/\+ ?€ ?5\b|digita(al|le versie|le print)|prijs volgt|cadeauverpakking/i);
  }
  await page.goto('/formaten');
  await expect(page.locator('main')).toContainText('Verzending inbegrepen naar België en Nederland.');
  await expect(page.locator('main')).toContainText('Mat of zijdeglans: zelfde prijs.');
  await expect(page.getByTestId('prijzen-nieuw')).toContainText('Meerdere routes op één poster: zelfde prijs als één route.');
  await page.goto('/verzending-en-retour');
  await expect(page.locator('main')).toContainText('Nederland: inbegrepen in de prijs.');
  await expect(page.locator('main [data-todo]').filter({ hasText: 'verzendprijs' })).toHaveCount(0);
});

test('geen verwijzing naar het gesloten ODR-platform', async ({ page }) => {
  for (const p of ALL) {
    await page.goto(p);
    const html = await page.content();
    expect(html, p).not.toMatch(/ec\.europa\.eu\/consumers\/odr|ODR-platform|geschillenbeslechting/i);
  }
});

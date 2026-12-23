import { expect, test } from '@playwright/test';
import { HOME_HERO } from '../../lib/features';

/** Phase 12, part A: new and reworked pages, footer, TODO markers. */

const ALL = ['/', '/maak', '/zone-2', '/cadeau', '/formaten', '/je-route-exporteren', '/vragen', '/verzending-en-retour', '/contact', '/over', '/wedstrijden', '/voorwaarden', '/privacy', '/cookies'];

test('footer in drie groepen met de juiste links', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer');
  const groups: [string, string[]][] = [
    ['Shop', ['Maak je poster', 'Zone 2', 'Cadeau', 'Formaten']],
    ['Hulp', ['Route exporteren', 'Vragen', 'Levering en retour', 'Contact']],
    ['Taper', ['Over Taper', 'Wedstrijden', 'Voorwaarden', 'Privacy', 'Cookies']],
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

test('Over Taper: tekst van main met houten lijst als keuze, zonder foto of voorbeeldtekst', async ({ page }) => {
  await page.goto('/over');
  await expect(page).toHaveTitle(/^Over Taper/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Over Taper');
  const main = page.locator('main');
  await expect(main).toContainText('Gedrukt op goed papier, en als je wil in een houten lijst, zodat je het elke dag ziet.');
  await expect(main).toContainText('De taper is de periode voor een wedstrijd');
  await expect(main).toContainText('Het beeldmerk: drie pijlen, vooruit maar zonder haast.');
  await expect(main).not.toContainText(/Voorbeeldtekst|in een echte lijst|Over mij/);
  await expect(main.locator('[data-todo]')).toHaveCount(0);
  await expect(page.getByTestId('foto-plaats')).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Over Taper' })).toHaveAttribute('href', '/over');
});

test('homepage: nieuwe inleiding; korte feiten in vier alinea\'s met de levertermijn', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main')).toContainText('Je route op de kaart, met je cijfers en een kort verhaal. Voor jezelf of als cadeau.');
  await expect(page.locator('main')).not.toContainText('Cadeau-klaar en ingelijst als je wil.');
  // Top block: four short facts as a list; the full short facts are lower on the page, under "In het kort".
  await expect(page.getByTestId('home-feiten').locator('li')).toHaveText([
    'Vanaf € 39',
    '30 × 40 of 50 × 70 cm',
    'Met of zonder houten lijst',
    'Gratis geleverd in België en Nederland, binnen 14 dagen',
  ]);
  const kortSectie = page.locator('section').filter({ has: page.getByRole('heading', { name: 'In het kort', level: 2 }) });
  await expect(kortSectie.getByTestId('kort')).toBeVisible();
  if (HOME_HERO === 'klassiek') {
    // Room above the buttons: at least 32 px between the list and "Maak je poster".
    const list = await page.getByTestId('home-feiten').boundingBox();
    const button = await page.locator('main').getByRole('link', { name: 'Maak je poster' }).first().boundingBox();
    expect(button!.y - (list!.y + list!.height)).toBeGreaterThanOrEqual(31.5);
  }
  for (const p of ['/', '/formaten', '/zone-2', '/vragen']) {
    await page.goto(p);
    const kort = page.getByTestId('kort').locator('p');
    await expect(kort, p).toHaveCount(4);
    await expect(kort.nth(0), p).toContainText('Voor wandelaars, lopers, fietsers en zwemmers, en als cadeau.');
    await expect(kort.nth(1), p).toContainText('Je kiest 30 × 40 of 50 × 70 cm');
    await expect(kort.nth(1), p).toContainText('Elke poster wordt gedrukt op mat Premium-papier van 200 g/m².');
    await expect(kort.nth(2), p).toContainText('incl. btw en verzending naar België en Nederland.');
    await expect(page.locator('main'), p).not.toContainText(/zijdeglans/i);
    await expect(kort.nth(3), p).toHaveText('Taper levert in België en Nederland. Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.');
  }
});

test('levertermijn op levering en retour, in de voorwaarden en in de vragen', async ({ page }) => {
  const zin = 'Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.';
  for (const p of ['/verzending-en-retour', '/voorwaarden']) {
    await page.goto(p);
    await expect(page.locator('main'), p).toContainText(zin);
  }
  await page.goto('/vragen');
  const vraag = page.locator('details').filter({ hasText: 'Hoe snel wordt mijn poster geleverd?' });
  await vraag.locator('summary').click();
  await expect(vraag).toContainText(zin);
});

test('voorwaarden: btw, meldtermijn, ombudsdienst, rechtbank en cadeaubon ingevuld', async ({ page }) => {
  await page.goto('/voorwaarden');
  const main = page.locator('main');
  for (const s of [
    'Prijzen zijn inclusief btw.',
    'Meld het binnen 14 dagen na levering, voor een snelle oplossing',
    'Belgisch recht is van toepassing. Bevoegd zijn de rechtbanken van de zetel van Taper, tenzij het consumentenrecht iets anders voorschrijft.',
    'Je hebt 14 dagen bedenktijd na de aankoop van een cadeaubon, zolang de bon niet gebruikt is.',
    'Een cadeaubon is niet inwisselbaar voor geld.',
    'sturen we de code opnieuw naar het e-mailadres van de koper',
  ])
    await expect(main).toContainText(s);
  await expect(main.getByRole('link', { name: 'consumentenombudsdienst.be' })).toHaveAttribute('href', 'https://consumentenombudsdienst.be');
  await expect(main.locator('[data-todo]')).toHaveCount(0);
  expect(await main.innerText()).not.toMatch(/VI\.53|6:230p|vervalt/);
});

test('privacybeleid: ontvangers per dienst, doorgifte, klacht bij de GBA, geen wachtlijst', async ({ page }) => {
  await page.goto('/privacy');
  const main = page.locator('main');
  for (const s of ['Mollie', 'Gelato', 'Resend', 'Supabase', 'Vercel', 'Anthropic', 'Doorgifte buiten de Europese Unie', 'Gegevensbeschermingsautoriteit'])
    await expect(main).toContainText(s);
  expect((await main.innerText()).toLowerCase()).not.toContain('wachtlijst');
  for (const s of [
    'Regio: EU (Ierland).',
    'Rechtsgrond: uitvoering van de afspraak met de tester.',
    '3 maanden na de testperiode',
    'Bestellingen: zolang de wettelijke boekhoudplicht duurt.',
    'Contactaanvragen: 12 maanden.',
    'Printbestanden en de route van je bestelling: 90 dagen na levering.',
    'Cadeaubonnen: 1 jaar na de vervaldatum.',
    'Met Supabase, Vercel, Gelato, Mollie en Resend werken we met hun standaard verwerkersovereenkomst.',
  ])
    await expect(main).toContainText(s);
});

test('levering, retour en garantie: geen herroepingsrecht, wel garantie en een nieuwe poster', async ({ page }) => {
  await page.goto('/verzending-en-retour');
  const main = page.locator('main');
  await expect(main).toContainText('herroepingsrecht');
  await expect(main).toContainText('wettelijke garantie');
  await expect(main).toContainText('gratis een nieuwe poster');
  await expect(main).toContainText('In België en Nederland.');
  await expect(main).toContainText('Meld het binnen 14 dagen na levering, voor een snelle oplossing');
  await expect(main.locator('[data-todo]')).toHaveCount(0);
  expect(await main.innerText()).not.toMatch(/VI\.53|6:230p|vervalt|—/);
});

test('formaten tonen de echte prijzen en lijsten uit lib/pricing.ts', async ({ page }) => {
  await page.goto('/formaten');
  await expect(page.getByTestId('prijstabel')).toContainText('€ 39');
  for (const s of ['Zwart hout', 'Naturel hout', 'Wit hout', 'staand of liggend']) await expect(page.locator('main')).toContainText(s);
});

test('prijsopdracht 14 december: meerprijs van een lijst, geen zijdeglans, geen digitale versie', async ({ page }) => {
  for (const path of ['/formaten', '/zone-2']) {
    await page.goto(path);
    const main = page.locator('main');
    for (const s of ['€ 39', '€ 49', '€ 69', '€ 99', '+ € 30', '+ € 50', 'Groot formaat, klaar om op te hangen.']) await expect(main, path).toContainText(s);
    const text = (await main.innerText()).replace(/\s+/g, ' ');
    expect(text, path).not.toMatch(/\+ ?€ ?5\b|digita(al|le versie|le print)|prijs volgt|cadeauverpakking/i);
  }
  await page.goto('/formaten');
  await expect(page.locator('main')).toContainText('Verzending inbegrepen naar België en Nederland.');
  await expect(page.getByTestId('papier')).toHaveText('Elke poster wordt gedrukt op mat Premium-papier van 200 g/m², ook in een lijst.');
  await expect(page.locator('main')).toContainText('onze drukker Gelato');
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

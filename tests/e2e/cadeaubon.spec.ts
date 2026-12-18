import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { outbox, uniqueEmail, waitForMail } from './helpers';

/** Phase 18: buy a gift card with a fake payment, get it by mail (with PDF), use it on an order, and manage it in /beheer. */

// Own address, so the limits per visitor are not shared with the other tests.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${1 + Math.floor(Math.random() * 250)}` } });

const total = (page: Page) => page.getByTestId('totaal');
const plain = (s: string) => s.replace(/\s+/g, ' ');

async function login(page: Page) {
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen/);
}

async function fillCard(page: Page, email: string, amount: string) {
  await page.goto('/cadeau');
  const form = page.getByTestId('cadeaubon-formulier');
  await form.getByLabel('Bedrag in euro').fill(amount);
  await form.getByLabel('Voornaam van de ontvanger').fill('Lotte');
  await form.getByLabel('Familienaam van de ontvanger').fill('Ontvanger');
  await form.getByLabel(/Persoonlijke boodschap/).fill('Voor je volgende kilometers');
  await form.getByLabel('Je voornaam').fill('Test');
  await form.getByLabel('Je familienaam').fill('Koper');
  await form.getByLabel('Je e-mailadres').fill(email);
  await form.getByLabel(/algemene voorwaarden/).check();
  return form;
}

async function pay(page: Page, result = 'Betaald') {
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await page.getByRole('button', { name: result, exact: true }).click();
}

async function buy(page: Page, amount: string): Promise<{ code: string; email: string }> {
  const email = uniqueEmail('koper');
  const form = await fillCard(page, email, amount);
  await form.getByRole('button', { name: /Cadeaubon betalen/ }).click();
  await pay(page);
  await expect(page.getByTestId('cadeaubonstatus')).toHaveAttribute('data-status', 'betaald');
  const mail = await waitForMail((m) => m.to === email && m.type === 'cadeaubon');
  return { code: mail.text.match(/TAPER-BON-[2-9A-Z]{4}-[2-9A-Z]{4}/)![0], email };
}

async function toCheckout(page: Page) {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(total(page)).toHaveText('€ 45');
  const email = uniqueEmail('sporter');
  await page.getByLabel('E-mailadres').fill(email);
  for (const [id, v] of Object.entries({
    firstName: 'Test',
    lastName: 'Klant',
    street: 'Voorbeeldstraat',
    houseNumber: '1',
    postalCode: '3500',
    city: 'Hasselt',
  }))
    await page.locator(`#billing\\.${id}`).fill(v);
  await page.getByLabel(/algemene voorwaarden/).check();
  return email;
}

async function apply(page: Page, code: string) {
  await page.getByLabel(/^Kortingscode of cadeaubon/).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
}

test('kopen: fouten, mislukte betaling, opnieuw betalen, mail met PDF in Uitgaande mails', async ({ page }, info) => {
  const email = uniqueEmail('koper');
  const form = await fillCard(page, email, '5');
  await expect(page.getByRole('main')).not.toContainText('binnenkort');
  await expect(page.getByTestId('bon-geldig')).toContainText(/geldig tot en met \d+ \w+ 20\d\d/);
  await form.getByRole('button', { name: /Cadeaubon betalen/ }).click();
  await expect(form.locator('#bon-amount-uitleg')).toHaveClass(/err/);
  await page.screenshot({ path: `test-results/cadeaubon-formulier-${info.project.name}.png`, fullPage: true });

  await form.getByLabel('Bedrag in euro').fill('75');
  await form.getByRole('button', { name: /Cadeaubon betalen/ }).click();
  await expect(page.getByText(/Taper cadeaubon [0-9A-F]{8}/)).toBeVisible();
  await pay(page, 'Mislukt');
  await expect(page.getByTestId('cadeaubonstatus')).toHaveAttribute('data-status', 'failed');
  expect(page.url()).not.toContain('t=');
  expect(outbox().some((m) => m.to === email)).toBe(false);

  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await pay(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt, je cadeaubon is betaald');
  await expect(page.locator('body')).not.toContainText('TAPER-BON-');
  await page.screenshot({ path: `test-results/cadeaubon-betaald-${info.project.name}.png`, fullPage: true });
  const mail = await waitForMail((m) => m.to === email && m.type === 'cadeaubon');
  expect(mail.text).toContain('Geldig tot en met');
  expect((mail as unknown as { attachments: string[] }).attachments).toEqual(['cadeaubon-taper.pdf']);
  expect(fs.readdirSync(path.join('.data', 'e2e', 'outbox')).some((f) => f.endsWith('cadeaubon-taper.pdf'))).toBe(true);

  await login(page);
  await page.goto('/beheer/mails?type=cadeaubon');
  await page.getByTestId('mails').locator('tr', { hasText: email }).getByRole('link', { name: 'Bekijk' }).click();
  const href = await page.getByRole('link', { name: 'cadeaubon-taper.pdf' }).getAttribute('href');
  const pdf = await page.request.get(href!);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('voornaam en familienaam apart (fase 19): elk veld verplicht, met de juiste autocomplete', async ({ page }) => {
  const form = await fillCard(page, uniqueEmail('koper'), '50');
  await expect(form.getByLabel('Je voornaam')).toHaveAttribute('autocomplete', 'given-name');
  await expect(form.getByLabel('Je familienaam')).toHaveAttribute('autocomplete', 'family-name');
  for (const label of ['Voornaam van de ontvanger', 'Familienaam van de ontvanger', 'Je voornaam', 'Je familienaam'])
    await form.getByLabel(label).fill('');
  await form.getByRole('button', { name: /Cadeaubon betalen/ }).click();
  await expect(form.locator('#bon-recipientFirstName-uitleg')).toHaveText('Vul de voornaam van de ontvanger in.');
  await expect(form.locator('#bon-recipientLastName-uitleg')).toHaveText('Vul de familienaam van de ontvanger in.');
  await expect(form.locator('#bon-buyerFirstName-uitleg')).toHaveText('Vul je voornaam in.');
  await expect(form.locator('#bon-buyerLastName-uitleg')).toHaveText('Vul je familienaam in.');
  await expect(page).toHaveURL(/\/cadeau$/);
});

test('rechtstreeks naar de ontvanger op een latere dag: bevestiging voor de koper, adres aanpassen en nu versturen in het beheer', async ({
  page,
}, info) => {
  const buyer = uniqueEmail('koper');
  const recipient = uniqueEmail('ontvanger');
  const form = await fillCard(page, buyer, '50');
  await form.getByLabel('Rechtstreeks naar de ontvanger').check();
  await form.getByLabel('E-mailadres van de ontvanger').fill(uniqueEmail('typfout'));
  const day = form.getByLabel('Op welke dag?');
  await day.fill((await day.getAttribute('max'))!);
  await form.getByRole('button', { name: /Cadeaubon betalen/ }).click();
  await pay(page);
  await expect(page.getByTestId('cadeaubonstatus')).toContainText('We mailen de bon op');
  const notice = await waitForMail((m) => m.to === buyer && m.type === 'cadeaubon_gepland');
  expect(notice.text).not.toContain('TAPER-BON-');

  await login(page);
  await page.goto('/beheer/cadeaubonnen');
  const row = page.getByTestId('cadeaubonnen').locator('tr', { hasText: buyer });
  await expect(row).toContainText('gepland op');
  await expect(row).toContainText('Test Koper');
  await expect(row).toContainText('Lotte Ontvanger');
  await page.getByRole('button', { name: 'Geplande mails nu versturen' }).click();
  await expect(page.getByRole('status').or(page.getByRole('alert')).first()).toBeVisible();
  await expect(row).toContainText('gepland op'); // not its day yet
  await row.getByRole('link').first().click();
  await page.getByLabel('E-mailadres').fill(recipient);
  await page.getByRole('button', { name: 'Adres opslaan' }).click();
  await expect(page.getByTestId('bon-gegevens')).toContainText(recipient);
  await page.getByRole('button', { name: 'Nu versturen' }).click();
  await expect(page.getByTestId('bon-mails')).toContainText(`cadeaubon naar ${recipient}`);
  await page.screenshot({ path: `test-results/cadeaubon-beheer-${info.project.name}.png`, fullPage: true });
  expect((await waitForMail((m) => m.to === recipient)).subject).toBe('Test Koper geeft je een cadeaubon van Taper');
});

test('gebruiken: eerst een poster volledig met de bon, daarna het restsaldo met bijbetaling', async ({
  page,
}, info) => {
  const { code } = await buy(page, '50');

  const first = await toCheckout(page);
  await apply(page, 'TAPER-BON-2222-2222');
  await expect(page.locator('#discountCode-err')).toBeVisible();
  await expect(total(page)).toHaveText('€ 45');
  await apply(page, code.toLowerCase());
  await expect(page.getByTestId('korting')).toHaveText(new RegExp(`Cadeaubon ${code}\\s*-€\\s45`));
  await expect(total(page)).toHaveText('€ 0');
  await expect(page.getByTestId('restsaldo')).toContainText('€ 5');
  await page.screenshot({ path: `test-results/cadeaubon-afrekenen-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Bestellen met je cadeaubon' }).click();
  // No payment page: straight to the order.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await expect(page.getByTestId('restsaldo')).toContainText('€ 5');
  await page.screenshot({ path: `test-results/cadeaubon-bestelling-${info.project.name}.png`, fullPage: true });
  const mail = await waitForMail((m) => m.to === first && m.type === 'bestelbevestiging');
  expect(plain(mail.text)).toContain(`Cadeaubon ${code}: -€ 45`);
  expect(plain(mail.text)).toContain('Resterend saldo op je cadeaubon: € 5');

  await toCheckout(page);
  await apply(page, code);
  await expect(total(page)).toHaveText('€ 40');
  await page.getByRole('button', { name: 'Betalen (€ 40)' }).click();
  await expect(page.getByText(/45,00 euro - 5,00 euro cadeaubon/)).toBeVisible();
  await pay(page, 'Mislukt');
  await expect(page.getByTestId('bestelstatus')).toHaveAttribute('data-status', 'betaling_mislukt');
  await expect(page.getByTestId('restsaldo')).toContainText('€ 5'); // back on the card
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await pay(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await expect(page.getByTestId('restsaldo')).toContainText('€ 0');

  await toCheckout(page);
  await apply(page, code);
  await expect(page.locator('#discountCode-err')).toBeVisible();
  await expect(total(page)).toHaveText('€ 45');

  await login(page);
  await page.goto('/beheer/cadeaubonnen');
  await page.getByRole('link', { name: code }).click();
  await expect(page.getByTestId('bon-saldo')).toHaveText('€ 0');
  // The page never gets wider than the screen (on a phone the tables scroll on their own).
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.evaluate(() => window.innerWidth)).toBe(page.viewportSize()!.width);
  for (const what of ['Aankoop', 'Gebruik', 'Vrijgave'])
    await expect(page.getByTestId('bon-logboek')).toContainText(what);
  await page.getByLabel(/Bedrag erbij of eraf/).fill('10');
  await page.getByLabel('Reden (verplicht)').fill('Test van de correctie');
  await page.getByRole('button', { name: 'Saldo aanpassen' }).click();
  await expect(page.getByTestId('bon-saldo')).toHaveText('€ 10');
  await expect(page.getByTestId('bon-logboek')).toContainText('Test van de correctie');
  await page.getByLabel('Ja, schakel deze bon uit').check();
  await page.getByRole('button', { name: 'Bon uitschakelen' }).click();
  await expect(page.getByTestId('bon-gegevens')).toContainText('Uitgeschakeld');
});

test('de bon blijft van toepassing bij een poster met lijst', async ({ page }) => {
  const { code } = await buy(page, '20');
  await toCheckout(page);
  await apply(page, code);
  await expect(total(page)).toHaveText('€ 25');
  await page.getByRole('link', { name: /Terug naar je ontwerp/ }).click();
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.getByTestId('korting')).toContainText(code);
  await expect(total(page)).toHaveText('€ 69');
});

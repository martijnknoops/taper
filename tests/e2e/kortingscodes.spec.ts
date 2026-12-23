import { expect, test, type Page } from '@playwright/test';
import { uniqueEmail, waitForMail } from './helpers';

/** Phase 16: make a code in /beheer, use it at checkout, and what happens with a frame or a failed payment. */

// Own address, so the limits per visitor (orders, wrong codes) are not shared with the other tests.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${1 + Math.floor(Math.random() * 250)}` } });

const total = (page: Page) => page.getByTestId('totaal');
const codeField = (page: Page) => page.getByLabel(/^Kortingscode/);
const codeRow = (page: Page, code: string) => page.getByTestId('kortingscodes').locator('tr', { hasText: code });

async function newCode(page: Page, tester: string, rule?: { kind: string; amount?: string; appliesTo: string }): Promise<string> {
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen/);
  await page.goto('/beheer/kortingscodes');
  await page.getByLabel('Naam van de tester').fill(tester);
  await page.getByLabel('Geldig tot en met').fill('2099-12-31');
  if (rule) {
    await page.getByLabel('Soort korting').selectOption({ label: rule.kind });
    if (rule.amount) await page.getByLabel('Bedrag in euro').fill(rule.amount);
    await page.getByLabel('Geldt voor').selectOption({ label: rule.appliesTo });
  }
  await page.getByRole('button', { name: 'Code aanmaken' }).click();
  const said = page.getByRole('status').filter({ hasText: `Code voor ${tester}` });
  await expect(said).toHaveText(/TAPER-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  const code = (await said.innerText()).split(': ')[1]!.trim();
  await expect(codeRow(page, code)).toContainText('Ongebruikt');
  return code;
}

async function toCheckout(page: Page) {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  await expect(total(page)).toHaveText('€ 39');
}

async function fillAndAccept(page: Page) {
  const email = uniqueEmail('tester');
  await page.getByLabel('E-mailadres').fill(email);
  for (const [id, v] of Object.entries({ firstName: 'Test', lastName: 'Klant', street: 'Voorbeeldstraat', houseNumber: '1', postalCode: '3500', city: 'Hasselt' }))
    await page.locator(`#billing\\.${id}`).fill(v);
  await page.getByLabel(/algemene voorwaarden/).check();
  return email;
}

test('code → € 1 → betaling mislukt (code weer vrij) → opnieuw betalen → gebruikt', async ({ page }, info) => {
  const tester = `Lotte${Date.now()}`;
  const code = await newCode(page, tester);
  if (info.project.name === 'desktop') await page.screenshot({ path: 'test-results/kortingscodes-beheer.png', fullPage: true });

  await toCheckout(page);
  const email = await fillAndAccept(page);
  await codeField(page).fill('TAPER-2222-2222');
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(page.locator('#discountCode-err')).toContainText('Deze kortingscode kennen we niet');
  await expect(total(page)).toHaveText('€ 39');

  // Enter applies the code; it does not order.
  await codeField(page).fill(code.toLowerCase());
  await codeField(page).press('Enter');
  await expect(page.getByTestId('korting')).toHaveText(new RegExp(`Kortingscode ${code}\\s*-€\\s38`));
  await expect(total(page)).toHaveText('€ 1');
  await expect(page.getByTestId('overzicht')).toContainText('€ 39');
  await page.screenshot({ path: `test-results/kortingscode-afrekenen-${info.project.name}.png`, fullPage: true });
  expect(page.url()).not.toContain('TAPER');

  await page.getByRole('button', { name: 'Betalen (€ 1)' }).click();
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await expect(page.getByText('€ 1,00')).toBeVisible();
  await expect(page.getByText('39,00 euro - 38,00 euro korting')).toBeVisible();
  const payUrl = page.url();

  await page.goto('/beheer/kortingscodes');
  await expect(codeRow(page, code)).toContainText('In gebruik');
  await page.goto(payUrl);
  await page.getByRole('button', { name: 'Mislukt' }).click();
  await expect(page.getByTestId('bestelstatus')).toHaveAttribute('data-status', 'betaling_mislukt');
  const orderUrl = page.url();
  await page.goto('/beheer/kortingscodes');
  await expect(codeRow(page, code)).toContainText('Ongebruikt');

  await page.goto(orderUrl);
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await expect(page.getByTestId('prijs')).toContainText(`Kortingscode ${code}`);
  await expect(page.getByTestId('prijs')).toContainText('€ 1');
  await expect(page.locator('body')).not.toContainText(tester);
  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging');
  expect(mail.text.replace(/\s+/g, ' ')).toContain(`Kortingscode ${code}: -€ 38`);
  expect(mail.html).not.toContain(tester);

  await page.goto('/beheer/kortingscodes');
  await expect(codeRow(page, code)).toContainText('Gebruikt');
  await codeRow(page, code).getByRole('link', { name: /TP-/ }).click();
  await expect(page.getByText(`Kortingscode: ${tester}`)).toBeVisible();
  await page.goto('/beheer/bestellingen');
  await expect(page.getByTestId('bestellingen').locator('tr', { hasText: email })).toContainText(`Kortingscode ${tester}`);
});

test('lijst kiezen laat de code vervallen, met een melding', async ({ page }) => {
  const code = await newCode(page, 'Testlijst');
  await toCheckout(page);
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(total(page)).toHaveText('€ 1');

  // A trip to the editor without choosing a frame: the code stays.
  await page.getByRole('link', { name: /Terug naar je ontwerp/ }).click();
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(total(page)).toHaveText('€ 1');

  await page.getByRole('link', { name: /Terug naar je ontwerp/ }).click();
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.locator('#discountCode-err')).toHaveText('Je kortingscode is vervallen: ze geldt alleen voor een poster zonder lijst.');
  await expect(total(page)).toHaveText('€ 69');
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(page.locator('#discountCode-err')).toHaveText('Deze kortingscode geldt alleen voor een poster zonder lijst.');
});

test('€ 5 korting voor een poster met lijst: van beheer tot bevestigingsmail', async ({ page }, info) => {
  // No amount filled in: choosing "Bedrag af" sets it to 5.
  const code = await newCode(page, `Lijst${Date.now()}`, { kind: 'Bedrag af', appliesTo: 'Posters met lijst' });
  await expect(codeRow(page, code)).toContainText(/€\s5 korting · met lijst/);
  await page.screenshot({ path: `test-results/kortingscodes-beheer-${info.project.name}.png`, fullPage: true });

  await toCheckout(page);
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(page.locator('#discountCode-err')).toHaveText('Deze kortingscode geldt alleen voor een poster met lijst.');
  await expect(total(page)).toHaveText('€ 39');

  await page.getByRole('link', { name: /Terug naar je ontwerp/ }).click();
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(total(page)).toHaveText('€ 69');
  const email = await fillAndAccept(page);
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(page.getByTestId('korting')).toHaveText(new RegExp(`Kortingscode ${code}\\s*-€\\s5$`));
  await expect(total(page)).toHaveText('€ 64');
  await page.getByRole('button', { name: 'Betalen (€ 64)' }).click();
  await expect(page.getByText('€ 64,00')).toBeVisible();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expect(page.getByTestId('prijs')).toContainText('€ 64');
  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging');
  expect(mail.text.replace(/\s+/g, ' ')).toContain(`Kortingscode ${code}: -€ 5`);

  await page.goto('/beheer/bestellingen');
  await page.getByTestId('bestellingen').locator('tr', { hasText: email }).getByRole('link', { name: /TP-/ }).click();
  await expect(page.locator('body')).toContainText(/-€\s5/);
  await expect(page.locator('body')).toContainText(/€\s64/);
});

test('een code met lijst vervalt als je daarna geen lijst meer kiest', async ({ page }) => {
  const code = await newCode(page, 'Testzonderlijst', { kind: 'Vaste eindprijs', amount: '12,50', appliesTo: 'Posters met lijst' });
  await expect(codeRow(page, code)).toContainText(/Eindprijs €\s12,50 · met lijst/);
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(total(page)).toHaveText('€ 12,50');
  await page.getByRole('link', { name: /Terug naar je ontwerp/ }).click();
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Geen lijst' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.locator('#discountCode-err')).toHaveText('Je kortingscode is vervallen: ze geldt alleen voor een poster met lijst.');
  await expect(total(page)).toHaveText('€ 39');
});

test('beheer weigert een bedrag buiten € 1 tot € 200', async ({ page }) => {
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen/);
  await page.goto('/beheer/kortingscodes');
  const rows = await page.getByTestId('kortingscodes').locator('tr').count();
  for (const [amount, message] of [
    ['0,99', 'Het bedrag is minstens € 1.'],
    ['200,01', 'Het bedrag is hoogstens € 200.'],
    ['10%', 'Vul een bedrag in euro in'],
  ] as const) {
    await page.getByLabel('Naam van de tester').fill('Testbedrag');
    await page.getByLabel('Geldig tot en met').fill('2099-12-31');
    await page.getByLabel('Bedrag in euro').fill(amount);
    await page.getByRole('button', { name: 'Code aanmaken' }).click();
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByTestId('kortingscodes').locator('tr')).toHaveCount(rows);
});

test('code ingevuld maar niet toegepast: eerst € 1 tonen, dan pas betalen', async ({ page }) => {
  const code = await newCode(page, 'Testvergeten');
  await toCheckout(page);
  await fillAndAccept(page);
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Betalen (€ 39)' }).click();
  await expect(total(page)).toHaveText('€ 1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  await page.getByRole('button', { name: 'Betalen (€ 1)' }).click();
  await expect(page.getByText('€ 1,00')).toBeVisible();
});

test('uitgeschakelde code werkt niet meer; kortingscodes zijn zonder login dicht', async ({ page, context }) => {
  const code = await newCode(page, 'Testuit');
  await codeRow(page, code).getByRole('button', { name: /Schakel .* uit/ }).click();
  await expect(codeRow(page, code)).toContainText('Uitgeschakeld');
  await toCheckout(page);
  await codeField(page).fill(code);
  await page.getByRole('button', { name: 'Toepassen' }).click();
  await expect(page.locator('#discountCode-err')).toHaveText('Deze kortingscode werkt niet meer.');
  await context.clearCookies();
  await page.goto('/beheer/kortingscodes');
  await expect(page).toHaveURL(/\/beheer\/login$/);
});

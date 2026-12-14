import { expect, test, type Page } from '@playwright/test';
import { linkFrom, outbox, uniqueEmail, waitForMail } from './helpers';

/** Editor → own GPX → checkout form → fake Mollie page. Returns the customer's e-mail address. */
async function orderUntilPayment(page: Page, opts: { gift?: boolean } = {}) {
  const email = uniqueEmail('klant');
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
  await page.getByRole('button', { name: 'Bestellen' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  await expect(page.getByTestId('totaal')).toHaveText('€ 89');
  await page.getByLabel('E-mailadres').fill(email);
  await page.locator('#billing\\.name').fill('Test Klant');
  await page.locator('#billing\\.street').fill('Voorbeeldstraat 1');
  await page.locator('#billing\\.postalCode').fill('3500');
  await page.locator('#billing\\.city').fill('Hasselt');
  if (opts.gift) {
    await page.getByLabel(/Dit is een cadeau/).check();
    await page.locator('#shipping\\.name').fill('Test Ontvanger');
    await page.locator('#shipping\\.street').fill('Cadeaulaan 2');
    await page.locator('#shipping\\.postalCode').fill('1234 AB');
    await page.locator('#shipping\\.city').fill('Utrecht');
    await page.locator('#shipping\\.country').selectOption('NL');
    await page.getByLabel('Boodschap op het kaartje (optioneel)').fill('Proficiat!');
  }
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await expect(page.getByText('€ 89,00')).toBeVisible();
  return email;
}

const status = (page: Page) => page.getByTestId('bestelstatus');

/** Paid, or already further (the print file is made right after payment). */
async function expectPaid(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await expect(status(page)).toHaveAttribute('data-status', /betaald|printbestand_klaar|bij_drukker_concept/);
}

test('betaald: bedankpagina toont betaald uit de database en er komt één bevestiging', async ({ page }) => {
  const email = await orderUntilPayment(page, { gift: true });
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');

  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging');
  expect(mail.subject).toMatch(/TP-\d{4}-\d{5}/);
  expect(mail.text).toContain('Test Ontvanger');
  expect(mail.text).toContain('Proficiat!');
  expect(mail.html).toMatch(/€(\u00a0|&nbsp;| )89/);
  await waitForMail((m) => m.type === 'intern_nieuwe_bestelling' && m.subject === mail.subject.replace('Bedankt voor je bestelling', 'Nieuwe betaalde bestelling'));
});

test('dubbele webhook geeft geen dubbele mail', async ({ page, request }) => {
  const email = await orderUntilPayment(page);
  const paymentId = new URL(page.url()).searchParams.get('id')!;
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
  for (let i = 0; i < 3; i++) {
    const res = await request.post('/api/webhooks/mollie', { form: { id: paymentId } });
    expect(res.status()).toBe(200);
  }
  await page.waitForTimeout(500);
  expect(outbox().filter((m) => m.to === email && m.type === 'bestelbevestiging')).toHaveLength(1);
});

test('terugkeren zonder betaling maakt de bestelling niet betaald', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Terug zonder te kiezen' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'wacht_op_betaling');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We wachten op je betaling');
  expect(outbox().some((m) => m.to === email && m.type === 'bestelbevestiging')).toBe(false);
});

test('mislukt → opnieuw betalen → betaald', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Mislukt' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'betaling_mislukt');
  await waitForMail((m) => m.to === email && m.type === 'betaling_mislukt');
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
});

test('verlopen → link uit de mail → opnieuw betalen → betaald', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Verlopen' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'verlopen');
  const mail = await waitForMail((m) => m.to === email && m.type === 'betaling_mislukt');
  expect(mail.subject).toContain('verlopen');
  await page.goto(linkFrom(mail.html, '/bestelling/'));
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
});

test('geannuleerd door de klant → opnieuw betalen mogelijk', async ({ page }) => {
  await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Geannuleerd' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'betaling_mislukt');
  await expect(page.getByRole('button', { name: /Opnieuw betalen/ })).toBeVisible();
});

test('webhook met onbekend id antwoordt 200', async ({ request }) => {
  const res = await request.post('/api/webhooks/mollie', { form: { id: 'tr_onbekend123' } });
  expect(res.status()).toBe(200);
});

test('bestelpagina zonder geldig token is niet zichtbaar', async ({ page }) => {
  const res = await page.goto('/bestelling/TP-2026-00003?t=fout');
  expect(res?.status()).toBe(404);
});

test('formulier toont fouten bij ontbrekende gegevens', async ({ page }) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await expect(page.locator('p[role=alert]')).toContainText('gemarkeerde velden');
  await expect(page.locator('#email-err')).toBeVisible();
});

import { expect, test } from '@playwright/test';
import { uniqueEmail, waitForMail } from './helpers';

test.skip(({ isMobile }) => isMobile, 'beheerflow alleen op desktop');

test('na betaling: printbestand + dry-run conceptorder, PDF downloaden, gesimuleerde verzending met mail', async ({ page }) => {
  // Bestellen en betalen
  const email = uniqueEmail('druk');
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await page.getByLabel('E-mailadres').fill(email);
  await page.locator('#billing\\.firstName').fill('Druk');
  await page.locator('#billing\\.lastName').fill('Klant');
  await page.locator('#billing\\.street').fill('Drukstraat');
  await page.locator('#billing\\.houseNumber').fill('9');
  await page.locator('#billing\\.postalCode').fill('9000');
  await page.locator('#billing\\.city').fill('Gent');
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging');
  const number = mail.subject.match(/TP-\d{4}-\d{5}/)![0];

  // Beheer
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await page.getByLabel('Zoeken').fill(number);
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByTestId('bestellingen').getByRole('link', { name: number }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen\/[0-9a-f-]{36}$/);

  // De automatische stap na betaling loopt in de achtergrond: herlaad tot het concept er is.
  await expect(async () => {
    await page.reload();
    await expect(page.locator('h1 + [data-status]')).toHaveAttribute('data-status', 'bij_drukker_concept');
  }).toPass({ timeout: 30_000 });

  const panel = page.getByTestId('drukker');
  await expect(panel).toContainText('dry-run');
  await expect(page.getByTestId('print-jobs')).toContainText('quote');
  await expect(page.getByTestId('print-jobs')).toContainText('draft');
  await page.getByTestId('print-jobs').locator('summary').filter({ hasText: 'draft' }).click();
  await expect(page.getByTestId('print-jobs')).toContainText('"orderType": "draft"');
  await expect(page.getByTestId('print-jobs')).toContainText(`"orderReferenceId": "${number}"`);

  // PDF downloaden
  const pdf = await page.request.get(await page.getByTestId('download-pdf').getAttribute('href') as string);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  // Bevestigen kan niet in nepmodus
  await expect(page.getByRole('button', { name: /Conceptorder bevestigen/ })).toBeDisabled();

  // Gesimuleerde verzending
  await page.getByLabel(/Simuleer melding/).selectOption('shipped');
  await page.getByRole('button', { name: 'Simuleer' }).click();
  await expect(page.locator('h1 + [data-status]')).toHaveAttribute('data-status', 'verzonden');
  const shipped = await waitForMail((m) => m.to === email && m.type === 'verzonden');
  expect(shipped.html).toContain(`https://example.test/track/${number}`);
});

test('PDF-download en exports zijn niet bereikbaar zonder login', async ({ request }) => {
  const res = await request.get('/beheer/bestellingen/00000000-0000-0000-0000-000000000000/printbestand');
  expect(res.status()).toBe(401);
});

test('bestandslink zonder geldige handtekening werkt niet', async ({ request }) => {
  const res = await request.get('/api/bestanden/bestellingen/TP-2026-00001/poster.pdf?exp=9999999999&sig=fout');
  expect(res.status()).toBe(403);
});

test('Gelato-webhook met onbekende order: 200', async ({ request }) => {
  const res = await request.post('/api/webhooks/gelato', { data: { orderId: 'onbekend' } });
  expect(res.status()).toBe(200);
});

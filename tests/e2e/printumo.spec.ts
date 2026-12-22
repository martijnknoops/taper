import path from 'node:path';
import { expect, test } from '@playwright/test';
import { uniqueEmail, waitForMail } from './helpers';

/** Runs against the server with PRINT_PARTNER=printumo in dry-run (port 3103): nothing leaves the machine. */
const OUTBOX = path.join(process.cwd(), '.data', 'e2e-printumo', 'outbox');

test('bestellen met Printumo tot "Wacht op bevestiging"; pas na bevestigen een order', async ({ page }) => {
  const email = uniqueEmail('printumo');
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await expect(page.getByRole('group', { name: 'Papier' })).toHaveCount(0);
  await page.getByRole('group', { name: 'Formaat' }).getByRole('button', { name: '50 × 70 cm' }).click();
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Naturel hout' }).click();
  await expect(page.getByTestId('lijst-meerprijs')).toContainText('Groot formaat.');
  await expect(page.getByTestId('lijst-meerprijs')).not.toContainText('klaar om op te hangen');
  await page.getByRole('button', { name: 'Bestellen', exact: true }).click();
  await page.getByLabel('E-mailadres').fill(email);
  await page.locator('#billing\\.firstName').fill('Print');
  await page.locator('#billing\\.lastName').fill('Klant');
  await page.locator('#billing\\.street').fill('Drukstraat');
  await page.locator('#billing\\.houseNumber').fill('9');
  await page.locator('#billing\\.postalCode').fill('9000');
  await page.locator('#billing\\.city').fill('Gent');
  // No quote at Printumo: the general delivery time, no invented dates.
  await expect(page.locator('main')).toContainText('Je poster wordt uiterlijk 14 dagen na je bestelling geleverd.');
  await expect(page.locator('main')).not.toContainText('Verwachte levering');
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging', 10_000, OUTBOX);
  const number = mail.subject.match(/TP-\d{4}-\d{5}/)![0];

  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await page.getByLabel('Zoeken').fill(number);
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByTestId('bestellingen').getByRole('link', { name: number }).click();
  await expect(page).toHaveURL(/\/beheer\/bestellingen\/[0-9a-f-]{36}$/);
  const pill = page.locator('h1 + [data-status]');
  // The print file is made in the background after the payment.
  await expect(async () => {
    await page.reload();
    await expect(pill).toHaveAttribute('data-status', 'wacht_op_bevestiging', { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await expect(pill).toHaveText('Wacht op bevestiging');

  const panel = page.getByTestId('drukker');
  await expect(panel).toContainText('Er is nog niets naar Printumo gestuurd');
  await expect(page.getByTestId('print-jobs')).toHaveCount(0);
  const png = await page.request.get((await page.getByTestId('download-pdf').getAttribute('href'))!);
  expect(png.headers()['content-type']).toBe('image/png');

  await panel.getByLabel('Ik heb het printbestand nagekeken').check();
  await panel.getByLabel(`Typ ${number} om te bevestigen`).fill('verkeerd');
  await panel.getByRole('button', { name: 'Bevestigen en naar Printumo sturen' }).click();
  await expect(panel.getByRole('alert')).toContainText(`Typ ${number}`);
  await expect(pill).toHaveAttribute('data-status', 'wacht_op_bevestiging');

  await panel.getByLabel('Ik heb het printbestand nagekeken').check();
  await panel.getByLabel(`Typ ${number} om te bevestigen`).fill(number);
  await panel.getByRole('button', { name: 'Bevestigen en naar Printumo sturen' }).click();
  await expect(pill).toHaveAttribute('data-status', 'in_productie');
  await expect(page.getByTestId('print-jobs').locator('summary').filter({ hasText: 'confirm' })).toHaveCount(1);
  await expect(page.getByTestId('tijdlijn')).toContainText('Dry-run: order niet echt naar Printumo gestuurd');
});

test('site en beheer noemen Printumo, met het juiste papier', async ({ page }) => {
  await page.goto('/formaten');
  await expect(page.getByTestId('papier')).toHaveText('Elke poster wordt gedrukt op 230 g/m² mat fine-art papier, ook in een lijst.');
  await page.goto('/privacy');
  await expect(page.locator('main')).toContainText('Printumo (drukken en verzenden, een bedrijf uit Nederland)');
  await expect(page.locator('main')).not.toContainText('Gelato');

  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await page.waitForURL('**/beheer/bestellingen');
  await page.goto('/beheer/drukker');
  await expect(page.getByTestId('drukker-printumo')).toContainText('algemene termijn');
  await expect(page.getByRole('button', { name: /Levertijden opvragen|codes controleren/ })).toHaveCount(0);
  await page.goto('/beheer/systeem');
  await expect(page.getByTestId('webhook-printumo')).toContainText('/api/webhooks/printumo');
});

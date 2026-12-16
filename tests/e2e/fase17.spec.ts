import { expect, test } from '@playwright/test';

/** Phase 17: the poster always fits. Shortened automatically = a notice; does not fit = ordering is blocked. */
test('te veel tekst: melding en bestellen geblokkeerd tot het past; ingekort verhaal wordt gemeld', async ({ page }, info) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  const order = page.getByRole('button', { name: 'Bestellen', exact: true });
  const poster = page.getByTestId('poster-preview');
  await expect(poster).toContainText('50:00');
  await expect(order).toBeEnabled();
  await expect(page.getByTestId('past-niet')).toHaveCount(0);

  // Landscape with the longest texts.
  await page.getByRole('group', { name: 'Richting' }).getByRole('button', { name: 'Liggend' }).click();
  await page.getByRole('group', { name: 'Lettertype' }).getByRole('button', { name: 'Klassiek' }).click();
  await page.getByLabel('Titel', { exact: true }).fill('Marathon van Duisburg met Wim en de rest');
  await page.getByLabel('Persoonlijke boodschap').fill('Voor iedereen die mee liep, riep, wachtte en reed. Volgend jaar opnieuw, en dan allemaal!');
  await page.getByLabel('Datum en plaats').fill('Zondag 18 mei 2025 · Duisburg, langs de Rijn en door de binnenstad');
  await page.getByLabel('Naam van de sporter').fill('Anna-Maria Vandenbroucke-Vanderstappen');
  await expect(page.getByTestId('past-niet')).toContainText('Je poster past niet');
  await expect(page.getByTestId('past-niet')).toContainText('de titel');
  await expect(page.getByTestId('past-niet-knop')).toBeVisible();
  await expect(order).toBeDisabled();
  await page.screenshot({ path: `test-results/fase17-past-niet-${info.project.name}.png` });

  // Shorter texts: it fits again, with a shortened story and a notice about it.
  await page.getByLabel('Titel', { exact: true }).fill('Mijn marathon');
  await page.getByLabel('Persoonlijke boodschap').fill('Samen!');
  await page.getByLabel('Datum en plaats').fill('Zondag 18 mei 2025');
  await page.getByLabel('Naam van de sporter').fill('Anna');
  await page.getByLabel('Verhaal op de poster', { exact: true }).fill(`Eerste zin op de poster. ${'Een zin die wat langer is en ruimte vraagt. '.repeat(6)}`.trim());
  await expect(page.getByTestId('past-niet')).toHaveCount(0);
  await expect(page.getByTestId('ingekort')).toContainText('Het verhaal is ingekort');
  await expect(page.getByTestId('verhaal-ingekort')).toBeVisible();
  await expect(poster).toContainText('Eerste zin op de poster.');
  await expect(poster).not.toContainText('…');
  await expect(order).toBeEnabled();
  await page.screenshot({ path: `test-results/fase17-ingekort-${info.project.name}.png` });

  await order.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
});

test('een ontwerp dat niet past, wordt ook bij het bestellen geweigerd', async ({ page }) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('button', { name: 'Bestellen', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  // Tamper with the stored design, as somebody could do in the browser.
  await page.evaluate(() => {
    const d = JSON.parse(sessionStorage.getItem('taper-ontwerp')!);
    d.config.orientation = 'liggend';
    d.config.options.font = 'klassiek';
    Object.assign(d.config.texts, { title: 'Marathon van Duisburg met Wim en de rest', sub: 'Zondag 18 mei 2025 · Duisburg, langs de Rijn en door de binnenstad', name: 'Anna-Maria Vandenbroucke-Vanderstappen', msg: 'Voor iedereen die mee liep, riep, wachtte en reed. Volgend jaar opnieuw, en dan allemaal!' });
    sessionStorage.setItem('taper-ontwerp', JSON.stringify(d));
  });
  await page.reload();
  await page.getByLabel('E-mailadres').fill('past-niet@voorbeeld.test');
  for (const [id, v] of Object.entries({ firstName: 'Test', lastName: 'Klant', street: 'Voorbeeldstraat', houseNumber: '1', postalCode: '3500', city: 'Hasselt' })) await page.locator(`#billing\\.${id}`).fill(v);
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /^Betalen/ }).click();
  await expect(page.getByText(/Je poster past niet.*Dat doe je in de editor/)).toBeVisible();
  await expect(page).toHaveURL(/\/bestellen/);
});

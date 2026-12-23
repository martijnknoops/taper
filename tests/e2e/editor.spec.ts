import fs from 'node:fs';
import { expect, test, type Request } from '@playwright/test';

const GPX = 'tests/fixtures/loop-10k.gpx';
const FIT = 'tests/fixtures/loop-10k.fit';

/** Collects every request the page makes, with its body. */
function recordRequests(page: import('@playwright/test').Page) {
  const seen: { url: string; body: Buffer | null }[] = [];
  page.on('request', (r: Request) => seen.push({ url: r.url(), body: r.postDataBuffer() }));
  return seen;
}

test('GPX: juiste afstand en tijd op de poster, bestand verlaat de browser niet', async ({ page }) => {
  const requests = recordRequests(page);
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles(GPX);
  const poster = page.getByTestId('poster-preview');
  await expect(poster).toContainText('Testloop 10 km');
  await expect(poster).toContainText('10,0');
  await expect(poster).toContainText('50:00');
  await expect(page.getByTestId('bron')).toContainText('300 m ingekort');

  // Ask for a story too: that request may only contain computed facts.
  await page.getByRole('button', { name: 'Stel een verhaal voor' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'standaardverhaal' })).toBeVisible();
  await expect(page.getByLabel('Verhaal op de poster', { exact: true })).toHaveValue(/10,0 km in 50:00/);

  const raw = fs.readFileSync(GPX, 'utf8');
  const withBody = requests.filter((r) => r.body && r.body.length > 0);
  for (const r of withBody) {
    const body = r.body!.toString('utf8');
    expect(body).not.toContain('<trkpt');
    expect(body).not.toContain('lat=');
    expect(body).not.toMatch(/52\.0\d{4}/); // geen breedtegraden
    expect(body.length).toBeLessThan(raw.length / 10);
  }
  const story = withBody.find((r) => r.url.endsWith('/api/verhaal'));
  expect(story).toBeTruthy();
  expect(Object.keys(JSON.parse(story!.body!.toString('utf8'))).sort()).toEqual(['facts', 'note', 'place', 'sport', 'tone']);
});

test('FIT: zelfde afstand en tijd als GPX, en geen ruwe bytes in een aanvraag', async ({ page }) => {
  const requests = recordRequests(page);
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles(FIT);
  const poster = page.getByTestId('poster-preview');
  await expect(poster).toContainText('10,0');
  await expect(poster).toContainText('50:00');
  const fit = fs.readFileSync(FIT);
  const header = fit.subarray(0, 14);
  for (const r of requests) if (r.body) expect(r.body.includes(header)).toBe(false);
});

test('foutmeldingen bij een verkeerd of te kort bestand', async ({ page }) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/te-kort.gpx');
  await expect(page.locator('p[role=alert]')).toContainText('te kort');
  await page.getByTestId('bestand').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') });
  await expect(page.locator('p[role=alert]')).toContainText('GPX- of FIT-bestand');
});

test('opties: stijl, toon, formaat en lijst veranderen poster en prijs', async ({ page }) => {
  await page.goto('/maak');
  await expect(page.getByTestId('prijs')).toHaveText('€ 39');
  await expect(page.getByText('incl. btw, verzending inbegrepen naar België en Nederland')).toBeVisible();
  // The digital version has no price: hidden, not "volgt" (price brief 14 December 2026).
  await expect(page.getByRole('group', { name: 'Formaat' }).getByRole('button', { name: /Digitaal/ })).toHaveCount(0);
  await expect(page.getByTestId('lijst-meerprijs')).toHaveText('Een lijst kost + € 30 bij 30 × 40 cm.');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Naturel hout' }).click();
  await expect(page.getByTestId('prijs')).toHaveText('€ 69');
  await page.getByRole('group', { name: 'Formaat' }).getByRole('button', { name: '50 × 70 cm' }).click();
  await expect(page.getByTestId('prijs')).toHaveText('€ 99');
  await expect(page.getByTestId('lijst-meerprijs')).toHaveText('Een lijst kost + € 50 bij 50 × 70 cm. Groot formaat, klaar om op te hangen.');
  // Every poster is matte since 22 December 2026: there is no choice of paper.
  await expect(page.getByRole('group', { name: 'Papier' })).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/zijdeglans/i);

  await page.getByRole('group', { name: 'Stijl' }).getByRole('button', { name: 'Nachtblauw' }).click();
  await expect(page.getByTestId('poster-preview').locator('svg rect').first()).toHaveAttribute('fill', '#111a2e');

  await page.getByRole('group', { name: 'Toon' }).getByRole('button', { name: 'Kort' }).click();
  await expect(page.getByLabel('Verhaal op de poster', { exact: true })).toHaveValue(/Gedaan\.$/);

  await page.getByLabel('Titel', { exact: true }).fill('Mijn race');
  await expect(page.getByTestId('poster-preview')).toContainText('Mijn race');
});

test('met de voorbeeldrit kan je niet bestellen', async ({ page }) => {
  await page.goto('/maak');
  await expect(page.getByRole('button', { name: 'Bestellen' })).toBeDisabled();
  await expect(page.getByText('Upload eerst je eigen route.')).toBeVisible();
});

test('emoji: uit de titel van het bestand en uit elk tekstveld, met een melding', async ({ page }) => {
  const notice = 'Emoji kunnen niet op de poster en zijn weggelaten.';
  await page.goto('/maak');
  const gpx = fs.readFileSync(GPX, 'utf8').replace('Testloop 10 km', 'De Warmste Week 🔥 loop in Oudsbergen');
  await page.getByTestId('bestand').setInputFiles({ name: 'loop.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) });
  const title = page.getByLabel('Titel', { exact: true });
  await expect(title).toHaveValue('De Warmste Week loop in Oudsbergen');
  await expect(page.getByTestId('weggelaten')).toHaveCount(0);

  for (const label of ['Titel', 'Datum en plaats', 'Naam van de sporter', 'Persoonlijke boodschap', 'Verhaal op de poster']) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill('Warm 🔥 weer');
    await expect(field).toHaveValue('Warm weer');
    await expect(page.locator('.fld').filter({ has: field }).getByTestId('weggelaten')).toHaveText(notice);
  }
  // Typing goes on normally, spaces included, and the notice goes away when you come back to the field.
  await title.fill('');
  await title.pressSequentially('Mijn loop');
  await expect(title).toHaveValue('Mijn loop');
  await expect(page.locator('.fld').filter({ has: title }).getByTestId('weggelaten')).toHaveCount(0);
  await expect(page.getByTestId('poster-preview')).not.toContainText('🔥');
});

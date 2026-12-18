import fs from 'node:fs';
import { expect, test, type Page, type Request } from '@playwright/test';
import { ZONE3_ENABLED } from '../../lib/features';

/**
 * Phase 11: Zone 3 and several routes on one poster. Phase 11b: Zone 3 is parked (lib/features.ts). The Zone 3 tests run
 * only while the switch is on; the tests for the parked state only while it is off. Runs on desktop and mobile, in shop mode (next dev) and in
 * showcase mode (production build, SITE_MODE=etalage).
 */
const F = (name: string) => `tests/fixtures/${name}`;
const TRIATHLON = ['triatlon-1-zwemmen.gpx', 'triatlon-2-fietsen.gpx', 'triatlon-3-lopen.gpx'].map(F);
const STAGES = [1, 2, 3, 4, 5, 6].map((i) => F(`etappe-${i}.gpx`));
const RAW_FILES = [...TRIATHLON, ...STAGES, F('heuvels.gpx'), F('triatlon.fit')];

const etalage = () => test.info().project.name.startsWith('etalage');

/** Every request the page makes, with its body. */
function recordRequests(page: Page) {
  const seen: { url: string; body: Buffer | null }[] = [];
  page.on('request', (r: Request) => seen.push({ url: r.url(), body: r.postDataBuffer() }));
  return seen;
}

/** No request may contain (a piece of) a raw GPX or FIT file. */
function expectNoRawFiles(requests: { url: string; body: Buffer | null }[]) {
  for (const r of requests) {
    expect(r.url).not.toContain('trkpt');
    if (!r.body || r.body.length === 0) continue;
    const body = r.body.toString('utf8');
    expect(body).not.toContain('<trkpt');
    expect(body).not.toContain('<gpx');
    expect(body).not.toMatch(/lat="/);
    for (const file of RAW_FILES) {
      const raw = fs.readFileSync(file);
      // FIT: the 14-byte header plus the first data bytes; GPX: a chunk from the middle of the track.
      const probe = file.endsWith('.fit') ? raw.subarray(0, 40) : raw.subarray(Math.floor(raw.length / 2), Math.floor(raw.length / 2) + 80);
      expect(r.body.includes(probe)).toBe(false);
    }
  }
}

async function chooseSeveral(page: Page, kind: 'Onderdelen van één wedstrijd' | 'Etappes' = 'Onderdelen van één wedstrijd') {
  await page.getByTestId('routekeuze').getByRole('button', { name: 'Meerdere routes' }).click();
  await page.getByRole('group', { name: 'Soort' }).getByRole('button', { name: kind }).click();
}

const legNames = (page: Page) => page.getByTestId('onderdeel').evaluateAll((els) => els.map((e) => e.getAttribute('data-naam')));
const poster = (page: Page) => page.getByTestId('poster-preview');

/** "Prijs volgt" and no order button at all. */
async function expectPriceToFollow(page: Page) {
  await expect(page.getByTestId('prijs')).toHaveText('Prijs volgt');
  await expect(page.getByTestId('prijs-volgt-uitleg')).toContainText('Bestellen kan zodra de prijs bekend is.');
  await expect(page.getByRole('button', { name: /^Bestellen/ })).toHaveCount(0);
}

test('triatlon als drie losse bestanden: onderdelen, wissels, totaal en geen ruw bestand in een aanvraag', async ({ page }) => {
  const requests = recordRequests(page);
  await page.goto('/maak');
  await chooseSeveral(page);
  await page.getByTestId('bestand').setInputFiles(TRIATHLON);
  await expect(page.getByTestId('onderdeel')).toHaveCount(3);
  expect(await legNames(page)).toEqual(['Zwemmen', 'Fietsen', 'Lopen']);
  await expect(page.getByTestId('wissels')).toHaveText('Wissels: T1 3:05 · T2 1:40');
  await expect(poster(page)).toContainText('Mijn triatlon');
  await expect(poster(page)).toContainText('51,5');
  await expect(poster(page)).toContainText('2:27:40');
  await expect(poster(page).locator('g[data-multi="kaart"]')).toHaveAttribute('data-legs', '3');
  await expect(page.getByTestId('bron')).toContainText('3 onderdelen');
  // Several routes: same price as one route (Martijn, 17 December 2026), no surcharge and no "Prijs volgt".
  await expect(page.getByTestId('prijs')).toHaveText('€ 45');
  await expect(page.getByTestId('prijs-volgt-uitleg')).toHaveCount(0);

  if (!etalage()) {
    // The story request may carry facts per leg, never the route.
    await page.getByRole('button', { name: 'Stel een verhaal voor' }).click();
    await expect(page.getByLabel('Verhaal op de poster', { exact: true })).toHaveValue(/Zwemmen/);
    const story = requests.find((r) => r.url.endsWith('/api/verhaal'));
    const body = JSON.parse(story!.body!.toString('utf8')) as { multi: { legs: unknown[] } };
    expect(Object.keys(body).sort()).toEqual(['facts', 'multi', 'note', 'place', 'tone']);
    expect(body.multi.legs).toHaveLength(3);
    expect(JSON.stringify(body)).not.toContain('points');
  }
  expectNoRawFiles(requests);
});

test('triatlon als één multisport-FIT: automatisch gesplitst in drie onderdelen', async ({ page }) => {
  const requests = recordRequests(page);
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles(F('triatlon.fit'));
  await expect(page.getByTestId('melding')).toContainText('3 onderdelen');
  await expect(page.getByTestId('routekeuze').getByRole('button', { name: 'Meerdere routes' })).toHaveAttribute('aria-pressed', 'true');
  expect(await legNames(page)).toEqual(['Zwemmen', 'Fietsen', 'Lopen']);
  await expect(page.getByTestId('wissels')).toHaveText('Wissels: T1 3:05 · T2 1:40');
  await expect(poster(page)).toContainText('2:27:40');
  expectNoRawFiles(requests);
});

test('volgorde wijzigen met het toetsenbord', async ({ page }) => {
  await page.goto('/maak');
  await chooseSeveral(page);
  await page.getByTestId('bestand').setInputFiles(TRIATHLON);
  await expect(page.getByTestId('onderdeel')).toHaveCount(3);
  const handle = page.getByRole('button', { name: 'Verplaats Zwemmen (pijltjestoetsen)' });
  await handle.focus();
  await page.keyboard.press('ArrowDown');
  expect(await legNames(page)).toEqual(['Fietsen', 'Zwemmen', 'Lopen']);
  // The focus stays on the moved leg, so you can keep going.
  await expect(page.getByRole('button', { name: 'Verplaats Zwemmen (pijltjestoetsen)' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  expect(await legNames(page)).toEqual(['Fietsen', 'Lopen', 'Zwemmen']);
  await expect(page.getByRole('status').filter({ hasText: 'Zwemmen staat nu op plaats 3' })).toBeAttached();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await legNames(page)).toEqual(['Zwemmen', 'Fietsen', 'Lopen']);
  // Removing a leg also works.
  await page.getByRole('button', { name: 'Lopen verwijderen' }).click();
  await expect(page.getByTestId('onderdeel')).toHaveCount(2);
});

test('etappes: raster en één kaart', async ({ page }) => {
  const requests = recordRequests(page);
  await page.goto('/maak');
  await chooseSeveral(page, 'Etappes');
  await page.getByTestId('bestand').setInputFiles(STAGES);
  await expect(page.getByTestId('onderdeel')).toHaveCount(6);
  expect(await legNames(page)).toEqual(['Etappe 1', 'Etappe 2', 'Etappe 3', 'Etappe 4', 'Etappe 5', 'Etappe 6']);
  await expect(page.getByTestId('wissels')).toHaveCount(0);
  await expect(poster(page).locator('g[data-multi="kaart"]')).toHaveAttribute('data-legs', '6');
  await page.getByRole('group', { name: 'Opmaak etappes' }).getByRole('button', { name: /Raster/ }).click();
  await expect(poster(page).locator('g[data-multi="raster"]')).toHaveAttribute('data-legs', '6');
  await expect(poster(page)).toContainText('Mijn meerdaagse');
  await page.getByRole('group', { name: 'Opmaak etappes' }).getByRole('button', { name: /Eén kaart/ }).click();
  await expect(poster(page).locator('g[data-multi="kaart"]')).toHaveCount(1);
  expectNoRawFiles(requests);
});

test('Zone 3: gestapelde lijnen en ringen, met "Prijs volgt" zonder bestelknop', async ({ page }) => {
  test.skip(!ZONE3_ENABLED, 'Zone 3 is geparkeerd (lib/features.ts)');
  const requests = recordRequests(page);
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles(F('heuvels.gpx'));
  await page.getByTestId('collectie').getByRole('button', { name: /Zone 3/ }).click();
  await expect(poster(page)).toHaveAttribute('data-collection', 'zone3');
  const ridges = poster(page).locator('g[data-zone3="lijnen"]');
  await expect(ridges).toHaveAttribute('data-lines', '40');
  await page.getByLabel('Aantal lijnen').fill('80');
  await expect(ridges).toHaveAttribute('data-lines', '80');
  // Gain: only the drawing changes, the real climbing on the poster stays the same.
  const climb = await poster(page).textContent();
  const before = Number(await ridges.getAttribute('data-units-per-m'));
  await page.getByLabel('Versterking').fill('4');
  await expect(ridges).not.toHaveAttribute('data-units-per-m', String(before));
  expect(Number(await ridges.getAttribute('data-units-per-m'))).toBeCloseTo(before * 4, 3);
  expect(await poster(page).textContent()).toBe(climb);
  await expectPriceToFollow(page);

  await page.getByRole('group', { name: 'Stijl Zone 3' }).getByRole('button', { name: 'Ringen' }).click();
  await expect(poster(page).locator('g[data-zone3="ringen"]')).toHaveAttribute('data-lines', '80');
  await page.getByRole('group', { name: 'Achtergrond' }).getByRole('button', { name: 'Donker' }).click();
  await expect(poster(page).locator('svg rect').first()).toHaveAttribute('fill', '#16213a');
  await expectPriceToFollow(page);
  expectNoRawFiles(requests);
});

test('Zone 3: melding bij een vlakke route en uitleg zonder hoogtegegevens', async ({ page }) => {
  test.skip(!ZONE3_ENABLED, 'Zone 3 is geparkeerd (lib/features.ts)');
  await page.goto('/maak?collectie=zone3');
  await expect(page.getByTestId('collectie').getByRole('button', { name: /Zone 3/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('bestand').setInputFiles(F('vlak.gpx'));
  await expect(page.getByTestId('vlakke-route')).toHaveText('Vlakke route: het effect is subtiel. Met de versterking maak je het zichtbaarder.');
  await page.getByTestId('bestand').setInputFiles(F('zonder-hoogte.gpx'));
  await expect(page.getByTestId('geen-hoogte')).toContainText('geen hoogtegegevens');
  await page.getByRole('button', { name: 'Kies Zone 2' }).click();
  await expect(poster(page)).toHaveAttribute('data-collection', 'zone2');
  await expect(page.getByTestId('geen-hoogte')).toHaveCount(0);
});

test('staand en liggend: de poster en het formaat volgen de keuze', async ({ page }) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles(F('heuvels.gpx'));
  const ratio = async () => {
    const vb = (await poster(page).locator('svg').first().getAttribute('viewBox'))!.split(' ').map(Number);
    return vb[2]! / vb[3]!;
  };
  await expect(poster(page)).toHaveAttribute('data-orientation', 'staand');
  expect(await ratio()).toBeLessThan(1);
  await page.getByTestId('richting').getByRole('button', { name: 'Liggend' }).click();
  await expect(poster(page)).toHaveAttribute('data-orientation', 'liggend');
  expect(await ratio()).toBeGreaterThan(1);
  // One route in Zone 2, landscape: still a normal price and (outside the showcase) orderable.
  await expect(page.getByTestId('prijs')).not.toHaveText('Prijs volgt');
  if (etalage()) await expect(page.getByRole('button', { name: 'Bestellen kan binnenkort' })).toBeDisabled();
  else await expect(page.getByRole('button', { name: 'Bestellen', exact: true })).toBeEnabled();
  // Landscape with several routes (in Zone 3 while it is on).
  if (ZONE3_ENABLED) await page.getByTestId('collectie').getByRole('button', { name: /Zone 3/ }).click();
  await chooseSeveral(page);
  // The file you already had becomes the first part, so nothing is lost.
  await expect(page.getByTestId('onderdeel')).toHaveCount(1);
  await page.getByTestId('bestand').setInputFiles(TRIATHLON);
  await expect(page.getByTestId('onderdeel')).toHaveCount(4);
  if (ZONE3_ENABLED) await expect(poster(page).locator('g[data-zone3="lijnen"]')).toHaveCount(1);
  else await expect(poster(page).locator('g[data-multi="kaart"]')).toHaveAttribute('data-legs', '4');
  expect(await ratio()).toBeGreaterThan(1);
  // Zone 3 has no price yet; several routes in Zone 2 cost the same as one route (17 December 2026).
  if (ZONE3_ENABLED) await expectPriceToFollow(page);
  else await expect(page.getByTestId('prijs')).toHaveText('€ 45');
});

test('pagina Zone 3, menu en startpagina', async ({ page }) => {
  test.skip(!ZONE3_ENABLED, 'Zone 3 is geparkeerd (lib/features.ts)');
  await page.goto('/');
  await expect(page.getByTestId('collecties').getByRole('link')).toHaveCount(2);
  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: 'Hoofdmenu' }).getByRole('link', { name: 'Zone 3' }).click();
  await expect(page).toHaveURL(/\/zone-3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zone 3');
  await expect(page.getByTestId('zone3-prijzen')).toContainText('Prijs volgt.');
  await page.getByRole('link', { name: 'Ontwerp je Zone 3-poster' }).click();
  await expect(page.getByTestId('collectie').getByRole('button', { name: /Zone 3/ })).toHaveAttribute('aria-pressed', 'true');
});

/** Public pages, as in app/sitemap.ts, plus the old Zone 3 address. */
const PUBLIC_PAGES = ['/', '/maak', '/zone-2', '/cadeau', '/wedstrijden', '/over', '/vragen', '/voorwaarden', '/privacy', '/cookies', '/verzending-en-retour', '/je-route-exporteren', '/contact', '/formaten', '/zone-3', '/robots.txt'];
const ZONE3_WORDS = /zone[\s\u00a0-]*3|zone3|hoogtelijn/gi;

/**
 * Two older Zone 2 elements use the same words in another meaning and stay (see docs/beslissingen.md, phase 11b):
 * the heart-rate zones chart on /zone-2 (Zone 1 to 5, explaining what Zone 2 is) and the map background "Hoogtelijnen"
 * (contour lines) in the editor. They are cut out before searching, and only those exact elements.
 */
function withoutZone2Meanings(path: string, html: string): string {
  // Not visible, so not searched: script contents (React's data for the browser) and <template> tags (in next dev the
  // 404 carries a diagnostic stack trace with the function name there). Title, meta and Open Graph tags are searched.
  let out = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<template\b[^>]*>/gi, '');
  if (path === '/zone-2') {
    const before = out;
    out = out.replace(/<figure[^>]*aria-labelledby="zones-cap"[\s\S]*?<\/figure>/, '');
    expect(out, 'hartslagzones op /zone-2').not.toBe(before);
  }
  if (path === '/maak') {
    const before = out;
    out = out.replace(/<div role="group" aria-label="Kaartachtergrond"[\s\S]*?<\/div>/, '');
    expect(out, 'kaartachtergrond in de editor').not.toBe(before);
  }
  return out;
}

test.describe('Zone 3 geparkeerd', () => {
  test.skip(ZONE3_ENABLED, 'alleen zolang Zone 3 geparkeerd is');

  test('/zone-3 geeft 404', async ({ page }) => {
    const res = await page.goto('/zone-3');
    expect(res!.status()).toBe(404);
    await expect(page).not.toHaveTitle(/zone 3/i);
  });

  test('geen enkele vermelding van Zone 3 of hoogtelijnen in de HTML van de publieke pagina\'s', async ({ request }) => {
    for (const path of PUBLIC_PAGES) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(path === '/zone-3' ? 404 : 200);
      const html = withoutZone2Meanings(path, await res.text());
      expect(html.match(ZONE3_WORDS), path).toBeNull();
    }
  });

  test('menu, footer en startpagina linken niet naar Zone 3', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('a[href*="zone-3"]')).toHaveCount(0);
    await expect(page.getByTestId('collecties')).toHaveCount(0);
    // Below 1024 px the main menu sits behind the "Menu" button (phase 12).
    const menu = page.getByRole('button', { name: 'Menu' });
    if (await menu.isVisible()) await menu.click();
    await expect(page.getByRole('navigation', { name: 'Hoofdmenu' }).getByRole('link', { name: 'Zone 2' })).toBeVisible();
  });

  test('editor: geen keuze van collectie, ook niet via ?collectie=zone3', async ({ page }) => {
    await page.goto('/maak?collectie=zone3');
    await expect(page.getByRole('heading', { name: '2. Stijl' })).toBeVisible();
    await page.getByTestId('bestand').setInputFiles(F('heuvels.gpx'));
    await expect(poster(page)).toContainText('Heuvelloop');
    await expect(poster(page)).toHaveAttribute('data-collection', 'zone2');
    await expect(page.getByTestId('collectie')).toHaveCount(0);
    await expect(page.getByTestId('zone3-opties')).toHaveCount(0);
    await expect(poster(page).locator('[data-zone3]')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText(/zone 3/i);
  });
});

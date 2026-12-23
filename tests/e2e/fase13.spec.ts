import { expect, test, type Page } from '@playwright/test';
import { HOME_HERO } from '../../lib/features';
import { answerText, faq } from '../../content/vragen';

/** Phase 13: socials, findability, mood photos (example photos via TAPER_SFEER_VOORBEELD) and the editor steps. */
const F = (name: string) => `tests/fixtures/${name}`;

async function jsonLd(page: Page) {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.map((r) => JSON.parse(r) as Record<string, unknown>);
}

test('footer: Instagram als gewone link met icoon, nieuw tabblad, 44 × 44 px; geen Facebook; niets van Meta geladen', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (/instagram|facebook|fbcdn|meta\./.test(new URL(r.url()).hostname)) external.push(r.url());
  });
  await page.goto('/');
  const ig = page.getByRole('contentinfo').getByRole('link', { name: 'Taper op Instagram' });
  await expect(ig).toHaveAttribute('href', 'https://www.instagram.com/taper.be/');
  await expect(ig).toHaveAttribute('target', '_blank');
  await expect(ig).toHaveAttribute('rel', /noopener/);
  await expect(ig.locator('svg')).toHaveCount(1);
  const box = (await ig.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('contentinfo').locator('a[data-network="facebook"]')).toHaveCount(0);
  await ig.focus();
  await expect(ig).toBeFocused();
  expect(await ig.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
  expect(external).toEqual([]);
});

test('titel, beschrijving, canonieke URL en Open Graph per pagina', async ({ page }) => {
  for (const [p, title] of [
    ['/', 'Taper: jouw race, aan de muur'],
    ['/vragen', 'Veelgestelde vragen · Taper'],
    ['/formaten', 'Formaten, papier en lijsten · Taper'],
  ] as const) {
    await page.goto(p);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{40,}/);
    // Next.js writes the homepage without the closing slash.
    const url = `https://www.taper.be${p === '/' ? '' : p}`;
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', url);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  }
});

test('JSON-LD: Organization op home, Product op /zone-2 en /formaten, FAQPage op /vragen gelijk aan de pagina', async ({ page }) => {
  await page.goto('/');
  expect((await jsonLd(page)).map((d) => d['@type'])).toEqual(['Organization']);
  for (const p of ['/zone-2', '/formaten']) {
    await page.goto(p);
    const [prod] = await jsonLd(page);
    expect(prod!['@type'], p).toBe('Product');
    expect(JSON.stringify(prod)).not.toMatch(/aggregateRating|review/i);
  }
  await page.goto('/vragen');
  const [data] = (await jsonLd(page)) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] }[];
  const summaries = await page.locator('details summary').allTextContents();
  expect(data!.mainEntity.map((q) => q.name)).toEqual(summaries);
  const answers = await page.locator('details p').allTextContents();
  expect(data!.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(answers);
  expect(answers).toEqual(faq(false).map((f) => answerText(f.answer)));
});

test('korte feitelijke alinea op home, zone-2, formaten en vragen; wedstrijden noemt België en Nederland', async ({ page }) => {
  for (const p of ['/', '/zone-2', '/formaten', '/vragen']) {
    await page.goto(p);
    await expect(page.getByTestId('kort'), p).toContainText('Taper levert in België en Nederland.');
  }
  await page.goto('/wedstrijden');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je wedstrijd op een poster');
  await expect(page.getByTestId('voorbeeldwedstrijden')).toContainText('de 20 km door Brussel');
  await expect(page.locator('main')).toContainText('geen partner van deze wedstrijden');
});

test('sfeerbeelden: AVIF en WebP zonder metadata, alleen het eerste beeld boven de vouw niet lazy', async ({ page, request }) => {
  await page.goto('/');
  if (HOME_HERO === 'klassiek') {
    // Homepage block: photo · poster · photo (HOME_MIX), the first photo is above the fold.
    const mix = page.getByTestId('home-mix');
    await expect(mix).toHaveAttribute('aria-label', 'Taper aan de muur en een voorbeeldposter');
    const parts = await mix.locator('[data-testid="home-mix-beeld"], [data-testid="home-mix-poster"]').evaluateAll((els) =>
      els.map((e) => e.querySelector('[data-sfeer]')?.getAttribute('data-sfeer') ?? 'poster'),
    );
    expect(parts).toEqual(['zone2-1-de-muur', 'poster', 'zone2-6-watersportbaan']);
    await expect(mix.getByTestId('ai-bijschrift')).toHaveCount(2);
    await expect(mix.getByTestId('ai-bijschrift').first()).toHaveText('Impressie, gemaakt met AI');
    await expect(mix.getByTestId('home-mix-poster')).toContainText('Voorbeeldposter met een verzonnen route en verzonnen gegevens.');
    const mixImgs = mix.locator('img');
    await expect(mixImgs.first()).toHaveAttribute('loading', 'eager');
    await expect(mixImgs.last()).toHaveAttribute('loading', 'lazy');
    await expect(mix.locator('source[type="image/avif"]').first()).toHaveAttribute('srcset', /zone2-1-de-muur-640\.avif 640w/);
    await expect.poll(() => mixImgs.first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  } else await expect(page.getByTestId('home-mix')).toHaveCount(0);
  // The single home photo (example photo in the tests) sits lower on the page: lazy.
  const home = page.getByTestId('sfeer-home').locator('picture');
  await expect(home).toHaveCount(1);
  await expect(home.locator('img')).toHaveAttribute('loading', 'lazy');
  await expect(home.locator('img')).toHaveAttribute('sizes', /.+/);
  await page.goto('/zone-2');
  await expect(page.getByTestId('sfeer-zone2').locator('[data-sfeer]')).toHaveCount(6);
  await expect(page.getByTestId('sfeer-zone2').locator('img').first()).toHaveAttribute('loading', 'lazy');
  await page.goto('/formaten');
  await expect(page.getByTestId('sfeer-formaten').locator('img')).toHaveAttribute('loading', 'lazy');
  const file = await request.get('/sfeer/voorbeeld/home-voorbeeld-640.webp');
  expect(file.status()).toBe(200);
  const body = await file.body();
  expect(body.includes(Buffer.from('Voorbeeldcamera'))).toBe(false);
  expect(body.includes(Buffer.from('Exif'))).toBe(false);
});

test.describe('editor: alle opties zichtbaar in de stappen', () => {
  test('geen "Meer opties", geen uitklapblokken; elke optie zichtbaar zonder iets open te klikken', async ({ page }) => {
    await page.goto('/maak');
    await expect(page.getByText('Meer opties')).toHaveCount(0);
    await expect(page.locator('main details')).toHaveCount(0);
    const headings = await page.locator('main h2').allTextContents();
    expect(headings).toEqual(['1. Je route', '2. Stijl', '3. Je verhaal', '4. Teksten', '5. Kaart en route', '6. Formaat en afwerking']);
    for (const s of ['route', 'stijl', 'verhaal', 'teksten', 'kaart', 'formaat']) await expect(page.locator(`[data-stap="${s}"] h2 + p.muted`)).toBeVisible();
    const groups = ['Stijl', 'Lettertype', 'Kaartachtergrond', 'Toon', 'Kleur van de route', 'Lijndikte', 'Plaats van de titel', 'Formaat', 'Richting', 'Lijst'];
    for (const g of groups) await expect(page.getByRole('group', { name: g, exact: true }), g).toBeVisible();
    for (const t of ['Afstand', 'Tijd', 'Tempo of snelheid', 'Hoogtemeters', 'Markeringen: start, snelste en zwaarste km', 'Kilometermarkers', 'Hoogteprofiel', 'Verhaal op de poster tonen'])
      await expect(page.getByLabel(t, { exact: true }), t).toBeVisible();
    for (const f of ['Titel', 'Datum en plaats', 'Naam van de sporter', 'Persoonlijke boodschap']) await expect(page.getByLabel(f, { exact: true }), f).toBeVisible();
    // Options sit in their step.
    await expect(page.locator('[data-stap="stijl"]').getByRole('group', { name: 'Lettertype' })).toBeVisible();
    await expect(page.locator('[data-stap="teksten"]').getByLabel('Hoogtemeters')).toBeVisible();
    await expect(page.locator('[data-stap="kaart"]').getByLabel('Kilometermarkers')).toBeVisible();
  });

  test('verbergregels: liggend zonder titelplaats, meerdere routes zonder tempo-opties; stap blijft staan', async ({ page }) => {
    await page.goto('/maak');
    await page.getByTestId('richting').getByRole('button', { name: 'Liggend' }).click();
    await expect(page.getByRole('group', { name: 'Plaats van de titel' })).toHaveCount(0);
    await page.getByTestId('routekeuze').getByRole('button', { name: 'Meerdere routes' }).click();
    await page.getByTestId('bestand').setInputFiles(['triatlon-1-zwemmen.gpx', 'triatlon-2-fietsen.gpx'].map(F));
    await expect(page.getByTestId('onderdeel')).toHaveCount(2);
    await expect(page.getByRole('group', { name: 'Kleur van de route' })).toHaveCount(0);
    await expect(page.getByLabel('Kilometermarkers')).toHaveCount(0);
    await expect(page.getByLabel('Tempo of snelheid')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '5. Kaart en route' })).toBeVisible();
    await expect(page.getByLabel(/Nummers bij de start/)).toBeVisible();
  });

  for (const width of [360, 390, 768]) {
    test(`voorbeeld blijft bereikbaar na een wijziging op ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 768 ? 800 : 1024 });
      await page.goto('/maak');
      const lijn = page.getByRole('group', { name: 'Lijndikte' }).getByRole('button', { name: 'Dik' });
      await lijn.scrollIntoViewIfNeeded();
      await lijn.click();
      await expect(lijn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('poster-preview')).not.toBeInViewport();
      await page.getByTestId('bekijk-poster').click();
      await expect(page.getByTestId('poster-preview')).toBeInViewport({ ratio: 0.5 });
    });
  }
});

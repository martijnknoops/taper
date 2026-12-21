import { expect, test } from '@playwright/test';

for (const [path, title] of [
  ['/voorwaarden', 'Algemene voorwaarden'],
  ['/privacy', 'Privacybeleid'],
  ['/cookies', 'Cookiebeleid'],
  ['/verzending-en-retour', 'Levering, retour en garantie'],
] as const) {
  test(`${path} is duidelijk een concept met [in te vullen]`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByTestId('concept')).toContainText('Concept, nog niet juridisch nagekeken');
  });
}

test('voorwaarden vermelden geen herroepingsrecht en gratis nieuwe poster; bedrijfsgegevens zijn ingevuld', async ({ page }) => {
  await page.goto('/voorwaarden');
  await expect(page.getByText('Geen herroepingsrecht voor gepersonaliseerde posters')).toBeVisible();
  await expect(page.getByText(/gratis een nieuwe poster/).first()).toBeVisible();
  const gegevens = page.getByTestId('bedrijfsgegevens');
  await expect(gegevens).toContainText('Ondernemingsnummer (KBO): 0671.734.797');
  await expect(gegevens.locator('[data-todo]')).toHaveCount(0);
});

test('privacybeleid: bestand wordt niet bewaard', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByText(/nooit naar ons verstuurd en nergens bewaard/)).toBeVisible();
});

test('geen cookies voor bezoekers', async ({ page, context }) => {
  for (const p of ['/', '/maak', '/zone-2', '/vragen']) await page.goto(p);
  expect(await context.cookies()).toEqual([]);
});

test('404-pagina in de huisstijl', async ({ page }) => {
  const res = await page.goto('/bestaat-niet');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deze pagina bestaat niet');
  await expect(page.getByRole('link', { name: 'Naar de homepage', exact: true })).toBeVisible();
});

test('testversie niet indexeren: noindex overal, robots.txt laat crawlen toe, geen sitemap; Open Graph-afbeelding', async ({ request, page }) => {
  const res = await page.goto('/');
  expect(res?.headers()['x-robots-tag']).toBe('noindex, nofollow');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  expect((await request.get('/sitemap.xml')).status()).toBe(404);
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/Allow: \/\s*$/m);
  expect(robots).not.toMatch(/Disallow|Sitemap/);
  const og = await request.get('/opengraph-image');
  expect(og.status()).toBe(200);
  expect(og.headers()['content-type']).toBe('image/png');
  expect(og.headers()['x-robots-tag']).toBe('noindex, nofollow');
});

test('analytics staat uit: de teller doet niets en zet geen cookie', async ({ request }) => {
  const res = await request.post('/api/a', { data: '/' });
  expect(res.status()).toBe(204);
  expect(res.headers()['set-cookie']).toBeUndefined();
});

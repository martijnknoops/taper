import { expect, test, type Page } from '@playwright/test';
import { HOME_HERO } from '../../lib/features';

/** Homepage scene (HOME_HERO = 'scene'): light by the hour, the replay, and less motion. */
test.skip(HOME_HERO !== 'scene', "alleen met HOME_HERO = 'scene' (lib/features.ts)");

const figure = (page: Page, part: 'km' | 'tijd' | 'hoogte') => page.getByTestId('hero-poster').locator(`[data-replay="${part}"]`);
const poster = (page: Page) => page.getByTestId('hero-poster');
const again = (page: Page) => page.getByRole('button', { name: 'Opnieuw afspelen' });
const skip = (page: Page) => page.getByRole('button', { name: 'Overslaan' });

async function expectFinished(page: Page) {
  await expect(poster(page)).toHaveAttribute('data-speelt', 'false');
  await expect(figure(page, 'km')).toHaveText('21,1');
  await expect(figure(page, 'tijd')).toHaveText('1:47:39');
  await expect(figure(page, 'hoogte')).toHaveText('69');
  await expect(page.locator('[data-replay-dot]')).toHaveCount(0);
  expect(await poster(page).locator('[data-replay="route"] line[style]').count()).toBe(0);
}

test('hero zichtbaar, met de poster, de feiten en werkende knoppen', async ({ page }) => {
  for (const [name, url] of [['Maak je poster', /\/maak$/], ['Geef het cadeau', /\/cadeau$/]] as const) {
    await page.goto('/');
    const hero = page.getByTestId('hero-scene');
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Jouw race, aan de muur.');
    await expect(hero.getByRole('img', { name: 'Voorbeeldposter: halve marathon' })).toBeVisible();
    await expect(hero.getByTestId('home-feiten').locator('li')).toHaveCount(4);
    await hero.getByRole('link', { name }).click();
    await expect(page).toHaveURL(url);
  }
});

test('de route loopt af: stipje en tellers, overslaan en opnieuw afspelen', async ({ page }) => {
  await page.goto('/');
  await poster(page).scrollIntoViewIfNeeded();
  await expect(poster(page)).toHaveAttribute('data-speelt', 'true');
  await expect(page.locator('[data-replay-dot]')).toHaveCount(1);
  await expect(figure(page, 'km')).not.toHaveText('21,1');
  await skip(page).click();
  await expect(skip(page)).toHaveCount(0);
  await expect(again(page)).toBeFocused();
  await expectFinished(page);
  await again(page).click();
  await poster(page).scrollIntoViewIfNeeded();
  await expect(poster(page)).toHaveAttribute('data-speelt', 'true');
  // By itself, in about 6 seconds.
  await expect(poster(page)).toHaveAttribute('data-speelt', 'false', { timeout: 15_000 });
  await expectFinished(page);
});

test('start pas als de poster in beeld is', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await expect(again(page)).toBeAttached();
  await page.waitForTimeout(800);
  await expectFinished(page);
  await poster(page).scrollIntoViewIfNeeded();
  await expect(poster(page)).toHaveAttribute('data-speelt', 'true');
});

test('met minder beweging staat de eindwaarde er meteen; ook als je de instelling onderweg wijzigt', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await poster(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await expectFinished(page);
  await expect(again(page)).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await again(page).click();
  await expect(poster(page)).toHaveAttribute('data-speelt', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectFinished(page);
});

test('een verborgen tab zet het afspelen stil', async ({ page }) => {
  await page.goto('/');
  await poster(page).scrollIntoViewIfNeeded();
  await expect(poster(page)).toHaveAttribute('data-speelt', 'true');
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  const before = await figure(page, 'tijd').textContent();
  await page.waitForTimeout(700);
  await expect(figure(page, 'tijd')).toHaveText(before!);
  await setHidden(false);
  await expect(figure(page, 'tijd')).not.toHaveText(before!);
});

test('het licht volgt het uur van de bezoeker, zonder waarschuwing in de console', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || /hydrat/i.test(m.text())) problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  for (const [hour, light] of [[8, 'ochtend'], [13, 'middag'], [21, 'avond']] as const) {
    await page.clock.setFixedTime(new Date(2026, 11, 23, hour, 0));
    await page.goto('/');
    await expect(page.getByTestId('hero-muur')).toHaveAttribute('data-licht', light);
  }
  expect(problems).toEqual([]);
});

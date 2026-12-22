import { expect, test, type Page } from '@playwright/test';
import { uniqueEmail } from './helpers';

/** Phase 9, part A: order stop and site notice in /beheer/instellingen. */

async function login(page: Page) {
  await page.goto('/beheer/login');
  await page.getByRole('button', { name: 'Dev-login' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellingen');
}

async function setOrderStop(page: Page, enabled: boolean, message = '') {
  await page.goto('/beheer/instellingen');
  const box = page.getByTestId('instelling-bestelstop');
  await box.getByLabel('Bestelstop aan').setChecked(enabled);
  await box.getByLabel(/Tekst voor bezoekers/).fill(message);
  await box.getByRole('button', { name: 'Bestelstop opslaan' }).click();
  await expect(box.getByRole('status')).toHaveText(/opgeslagen|Niets gewijzigd/);
}

async function setNotice(page: Page, enabled: boolean, text = '', link = '') {
  await page.goto('/beheer/instellingen');
  const box = page.getByTestId('instelling-melding');
  await box.getByLabel('Melding tonen').setChecked(enabled);
  await box.getByLabel(/^Tekst/).fill(text);
  await box.getByLabel(/^Link/).fill(link);
  await box.getByRole('button', { name: 'Melding opslaan' }).click();
  await expect(box.getByRole('status')).toHaveText(/opgeslagen|Niets gewijzigd/);
}

test.describe('zonder login', () => {
  test('/beheer/instellingen stuurt door naar de login', async ({ page }) => {
    await page.goto('/beheer/instellingen');
    await expect(page).toHaveURL(/\/beheer\/login$/);
  });
});

test.describe('met dev-login', () => {
  // These tests change global settings; run them once (desktop), like the other tests that change data.
  test.skip(({ isMobile }) => isMobile, 'wijzigt globale instellingen');

  test('melding verschijnt onder de testbanner en verdwijnt weer; wijzigingen staan in het logboek', async ({ page }) => {
    await login(page);
    try {
      await setNotice(page, true, 'Tot 6 januari leveren we niet.', '/vragen');
      await expect(page.getByTestId('instellingen-log')).toContainText('Tot 6 januari leveren we niet.');
      await expect(page.getByTestId('instellingen-log')).toContainText('beheer@taper.test');

      for (const path of ['/', '/zone-2', '/vragen']) {
        await page.goto(path);
        const notice = page.getByTestId('melding');
        await expect(notice).toContainText('Tot 6 januari leveren we niet.');
        const bannerBox = await page.getByTestId('testbanner').boundingBox();
        const noticeBox = await notice.boundingBox();
        expect(noticeBox!.y).toBeGreaterThanOrEqual(bannerBox!.y + bannerBox!.height - 1);
      }
      await page.getByTestId('melding').getByRole('link', { name: 'Meer info' }).click();
      await expect(page).toHaveURL(/\/vragen$/);

      // Not on the admin pages.
      await page.goto('/beheer/instellingen');
      await expect(page.getByTestId('melding')).toHaveCount(0);

      await setNotice(page, false, 'Tot 6 januari leveren we niet.', '/vragen');
      await page.goto('/');
      await expect(page.getByTestId('melding')).toHaveCount(0);
    } finally {
      await setNotice(page, false);
    }
  });

  test('een link met javascript: wordt geweigerd', async ({ page }) => {
    await login(page);
    await page.goto('/beheer/instellingen');
    const box = page.getByTestId('instelling-melding');
    await box.getByLabel('Melding tonen').check();
    await box.getByLabel(/^Tekst/).fill('Klik hier');
    await box.getByLabel(/^Link/).fill('javascript:alert(1)');
    await box.getByRole('button', { name: 'Melding opslaan' }).click();
    await expect(box.getByRole('alert')).toContainText('https://');
    await page.goto('/');
    await expect(page.getByTestId('melding')).toHaveCount(0);
  });

  test('bestelstop: ontwerpen kan, bestellen niet (ook niet met een rechtstreeks verzoek)', async ({ page, context }) => {
    await login(page);
    const admin = await context.newPage();
    try {
      // 1. The visitor fills in the checkout form while ordering is still open.
      await page.goto('/maak');
      await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
      await page.getByRole('button', { name: 'Bestellen' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
      await page.getByLabel('E-mailadres').fill(uniqueEmail('stop'));
      await page.locator('#billing\\.firstName').fill('Test');
      await page.locator('#billing\\.lastName').fill('Klant');
      await page.locator('#billing\\.street').fill('Voorbeeldstraat');
      await page.locator('#billing\\.houseNumber').fill('1');
      await page.locator('#billing\\.postalCode').fill('3500');
      await page.locator('#billing\\.city').fill('Hasselt');
      await page.getByLabel(/algemene voorwaarden/).check();

      // 2. Meanwhile the admin turns the order stop on.
      await setOrderStop(admin, true, 'Tot 6 januari nemen we geen bestellingen aan.');

      // 3. The open (stale) form posts to the server action: refused on the server.
      const actionRequest = page.waitForRequest((r) => r.method() === 'POST' && !!r.headers()['next-action']);
      await page.getByRole('button', { name: /Betalen/ }).click();
      const req = await actionRequest;
      await expect(page.locator('p[role=alert]')).toContainText('Tot 6 januari nemen we geen bestellingen aan.');
      await expect(page).toHaveURL(/\/bestellen$/);

      // 4. Replaying the exact POST request directly gives the same refusal and no payment link.
      const res = await page.request.post(req.url(), { headers: req.headers(), data: req.postData() ?? '' });
      const body = await res.text();
      expect(body).toContain('Tot 6 januari nemen we geen bestellingen aan.');
      expect(body).not.toContain('/dev/betaling');

      // 5. The pages show the text; the editor keeps working but cannot order.
      await page.goto('/maak');
      await expect(page.getByTestId('bestelstop')).toContainText('Tot 6 januari');
      await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
      await expect(page.getByTestId('poster-preview')).toContainText('50:00');
      await expect(page.getByRole('button', { name: 'Bestellen' })).toBeDisabled();
      await page.goto('/bestellen');
      await expect(page.getByTestId('bestelstop')).toContainText('Tot 6 januari');
      await expect(page.getByRole('button', { name: /Betalen/ })).toHaveCount(0);

      // 6. The change log shows who did it.
      await admin.goto('/beheer/instellingen');
      await expect(admin.getByTestId('instellingen-log')).toContainText('Bestelstop');
    } finally {
      await setOrderStop(admin, false);
    }
    await page.goto('/bestellen');
    await expect(page.getByRole('button', { name: /Betalen/ })).toBeVisible();
  });

  test('een opslagverzoek zonder login wordt geweigerd', async ({ page, browser }) => {
    await login(page);
    // Capture a real save request (notice on), then switch the notice off again.
    await page.goto('/beheer/instellingen');
    const box = page.getByTestId('instelling-melding');
    await box.getByLabel('Melding tonen').check();
    await box.getByLabel(/^Tekst/).fill('Alleen voor beheerders');
    const actionRequest = page.waitForRequest((r) => r.method() === 'POST' && !!r.headers()['next-action']);
    await box.getByRole('button', { name: 'Melding opslaan' }).click();
    const req = await actionRequest;
    await expect(box.getByRole('status')).toHaveText(/opgeslagen/);
    await setNotice(page, false);

    // Replay the same request from a fresh browser without the session cookie.
    const anon = await browser.newContext();
    const headers = { ...req.headers() };
    delete headers.cookie;
    const res = await anon.request.post(req.url(), { headers, data: req.postData() ?? '' });
    expect(await res.text()).not.toContain('opgeslagen');
    await anon.close();
    await page.goto('/');
    await expect(page.getByTestId('melding')).toHaveCount(0);
  });
});

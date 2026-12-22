import { expect, test } from '@playwright/test';
import { outbox, uniqueEmail, waitForMail } from './helpers';

/** Phase 18: one contact form for everybody. */
const SUBJECTS = ['Vraag over een bestelling', 'Cadeaubon', 'Samenwerking (wedstrijd of club)', 'Iets anders'];

for (const [i, subject] of SUBJECTS.entries())
  test.describe(`contactformulier: ${subject}`, () => {
    test.use({ extraHTTPHeaders: { 'x-forwarded-for': `192.0.2.${1 + i * 50 + Math.floor(Math.random() * 45)}` } });
    test('mail naar Taper met Reply-To, kopie naar de afzender, en zichtbaar in het beheer', async ({ page }, info) => {
      const email = uniqueEmail('vraag');
      await page.goto('/contact');
      await page.getByLabel('Voornaam').fill('Test');
      await page.getByLabel('Familienaam').fill('Afzender');
      await page.getByLabel('E-mailadres').fill(email);
      await page.getByLabel('Onderwerp').selectOption({ label: subject });
      await page.getByLabel(/Bestelnummer/).fill('TP-2026-00001');
      const club = page.getByLabel(/Wedstrijd of club/);
      if (subject.startsWith('Samenwerking')) await club.fill('Voorbeeldloop');
      else await expect(club).toHaveCount(0);
      await page.getByLabel('Bericht').fill('Dit is mijn vraag.');
      if (i === 2) await page.screenshot({ path: `test-results/contact-${info.project.name}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Versturen' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'goed aangekomen' })).toBeVisible();

      const intern = await waitForMail((m) => m.type === 'contact_intern' && m.text.includes(email));
      expect(intern).toMatchObject({ to: 'intern@taper.test', subject: `${subject}: Test Afzender`, replyTo: email });
      expect(intern.text).toContain('Voornaam: Test');
      expect(intern.text).toContain('Familienaam: Afzender');
      const copy = await waitForMail((m) => m.type === 'contact_bevestiging' && m.to === email);
      expect(copy.text).toContain('Bedankt voor je bericht, Test');
      expect(copy.text).toContain('Dit is mijn vraag.');
      expect(copy.text).toContain('zo snel mogelijk');

      await page.goto('/beheer/login');
      await page.getByRole('button', { name: 'Dev-login' }).click();
      await expect(page).toHaveURL(/\/beheer\/bestellingen/);
      await page.goto('/beheer/contact');
      const request = page.getByTestId('contact').locator('article', { hasText: email });
      await expect(request).toContainText(subject);
      await expect(request).toContainText('Test Afzender');
      await expect(request).toContainText('TP-2026-00001');
    });
  });

test.describe('contactformulier: spam', () => {
  test.use({ extraHTTPHeaders: { 'x-forwarded-for': `192.0.2.${201 + Math.floor(Math.random() * 50)}` } });
  test('de onzichtbare honeypot houdt spam tegen', async ({ page }) => {
    const email = uniqueEmail('robot');
    await page.goto('/contact');
    await page.getByLabel('Voornaam').fill('Robot');
    await page.getByLabel('Familienaam').fill('Spam');
    await page.getByLabel('E-mailadres').fill(email);
    await page.getByLabel('Onderwerp').selectOption({ label: 'Iets anders' });
    await page.getByLabel('Bericht').fill('Koop nu');
    const trap = page.locator('input[name="website"]');
    await expect(trap).not.toBeInViewport();
    await trap.evaluate((el: HTMLInputElement) => (el.value = 'https://spam.voorbeeld.test'));
    await page.getByRole('button', { name: 'Versturen' }).click();
    await page.waitForTimeout(1500);
    expect(outbox().some((m) => m.to === email || m.text.includes(email))).toBe(false);
  });
});

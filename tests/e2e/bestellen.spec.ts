import { expect, test, type Page } from '@playwright/test';
import { linkFrom, outbox, uniqueEmail, waitForMail } from './helpers';

/** Default design: own 10 km GPX, 30 × 40 in a black frame (€ 89). */
async function blackFrame30x40(page: Page) {
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Zwart hout' }).click();
}

/** Editor → own GPX → checkout form → fake Mollie page. Returns the customer's e-mail address. */
async function orderUntilPayment(page: Page, opts: { gift?: boolean; design?: (page: Page) => Promise<void>; total?: string; overview?: (page: Page) => Promise<void> } = {}) {
  const { design = blackFrame30x40, total = '€ 89' } = opts;
  const email = uniqueEmail('klant');
  await page.goto('/maak');
  await design(page);
  await expect(page.getByTestId('prijs')).toHaveText(total);
  await page.getByRole('button', { name: 'Bestellen', exact: true }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestellen');
  await expect(page.getByTestId('totaal')).toHaveText(total);
  await opts.overview?.(page);
  await page.getByLabel('E-mailadres').fill(email);
  await page.locator('#billing\\.firstName').fill('Test');
  await page.locator('#billing\\.lastName').fill('Klant');
  await page.locator('#billing\\.street').fill('Voorbeeldstraat');
  await page.locator('#billing\\.houseNumber').fill('1');
  await page.locator('#billing\\.postalCode').fill('3500');
  await page.locator('#billing\\.city').fill('Hasselt');
  if (opts.gift) {
    await page.getByLabel(/Dit is een cadeau/).check();
    await page.locator('#shipping\\.firstName').fill('Test');
    await page.locator('#shipping\\.lastName').fill('Ontvanger');
    await page.locator('#shipping\\.street').fill('Cadeaulaan');
    await page.locator('#shipping\\.houseNumber').fill('2');
    await page.locator('#shipping\\.postalCode').fill('1234 AB');
    await page.locator('#shipping\\.city').fill('Utrecht');
    await page.locator('#shipping\\.country').selectOption('NL');
    // The gift message field is hidden until the thank-you card exists (lib/gift-note.ts).
    await expect(page.getByLabel(/Boodschap op het kaartje/)).toHaveCount(0);
  }
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await expect(page.getByText(`${total},00`)).toBeVisible();
  return email;
}

const PERIOD = /^Verwachte levering: tussen \d{1,2} [a-z]+ \d{4} en \d{1,2} [a-z]+ \d{4}$/;

const status = (page: Page) => page.getByTestId('bestelstatus');

/** Paid, or already further (the print file is made right after payment). */
async function expectPaid(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');
  await expect(status(page)).toHaveAttribute('data-status', /betaald|printbestand_klaar|bij_drukker_concept/);
}

test('betaald: bedankpagina toont betaald uit de database en er komt één bevestiging', async ({ page }) => {
  const email = await orderUntilPayment(page, { gift: true });
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bedankt voor je bestelling');

  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging');
  expect(mail.subject).toMatch(/TP-\d{4}-\d{5}/);
  expect(mail.text).toContain('Test Ontvanger');
  // Expected delivery (phase 15, invented by the mock printer): the same period in the mail and on the order page.
  const period = (await page.getByTestId('levertijd').innerText()).trim();
  expect(period).toMatch(PERIOD);
  expect(mail.text.replace(/\s+/g, ' ')).toContain(period);
  // No gift message in the mail until the thank-you card exists (lib/gift-note.ts).
  expect(mail.text.replace(/\s+/g, ' ')).not.toMatch(/boodschap op het kaartje/i);
  expect(mail.html).not.toMatch(/boodschap op het kaartje/i);
  expect(mail.html).toMatch(/€(\u00a0|&nbsp;| )89/);
  await waitForMail((m) => m.type === 'intern_nieuwe_bestelling' && m.subject === mail.subject.replace('Bedankt voor je bestelling', 'Nieuwe betaalde bestelling'));
});

test('dubbele webhook geeft geen dubbele mail', async ({ page, request }) => {
  const email = await orderUntilPayment(page);
  const paymentId = new URL(page.url()).searchParams.get('id')!;
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
  for (let i = 0; i < 3; i++) {
    const res = await request.post('/api/webhooks/mollie', { form: { id: paymentId } });
    expect(res.status()).toBe(200);
  }
  await page.waitForTimeout(500);
  expect(outbox().filter((m) => m.to === email && m.type === 'bestelbevestiging')).toHaveLength(1);
});

test('terugkeren zonder betaling maakt de bestelling niet betaald', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Terug zonder te kiezen' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'wacht_op_betaling');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We wachten op je betaling');
  expect(outbox().some((m) => m.to === email && m.type === 'bestelbevestiging')).toBe(false);
});

test('mislukt → opnieuw betalen → betaald', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Mislukt' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'betaling_mislukt');
  await waitForMail((m) => m.to === email && m.type === 'betaling_mislukt');
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await expect(page.getByRole('heading', { name: 'Nep-betaalpagina' })).toBeVisible();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
});

test('verlopen → link uit de mail → opnieuw betalen → betaald', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Verlopen' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'verlopen');
  const mail = await waitForMail((m) => m.to === email && m.type === 'betaling_verlopen');
  expect(mail.subject).toContain('verlopen');
  await page.goto(linkFrom(mail.html, '/bestelling/'));
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
});

test('geannuleerd door de klant → eigen status en mail → later toch betalen', async ({ page }) => {
  const email = await orderUntilPayment(page);
  await page.getByRole('button', { name: 'Geannuleerd' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'geannuleerd');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je bestelling is geannuleerd');
  const mail = await waitForMail((m) => m.to === email && m.type === 'betaling_geannuleerd');
  expect(mail.subject).toMatch(/^Je bestelling TP-\d{4}-\d{5} is geannuleerd$/);
  expect(outbox().some((m) => m.to === email && m.type === 'betaling_mislukt')).toBe(false);
  await page.goto(linkFrom(mail.html, '/bestelling/'));
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
});

test('twee keer "Mislukt" op de nepbetaalpagina geeft één mail, ook na een tweede poging', async ({ page }) => {
  const email = await orderUntilPayment(page);
  const payUrl = page.url();
  const id = new URL(payUrl).searchParams.get('id')!;
  // Double click: the same choice is posted twice at (nearly) the same time.
  const post = () => page.request.post('/dev/betaling/kies', { form: { id, keuze: 'failed' }, maxRedirects: 0 });
  const both = await Promise.all([post(), post()]);
  expect(both.map((r) => r.status())).toEqual([303, 303]);
  await page.goto(payUrl);
  await page.getByRole('button', { name: 'Mislukt' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'betaling_mislukt');
  await page.getByRole('button', { name: /Opnieuw betalen/ }).click();
  await page.getByRole('button', { name: 'Mislukt' }).click();
  await expect(status(page)).toHaveAttribute('data-status', 'betaling_mislukt');
  await page.waitForTimeout(500);
  expect(outbox().filter((m) => m.to === email && m.type === 'betaling_mislukt')).toHaveLength(1);
});

test('naam, huisnummer en bus: eigen velden, autocomplete, fouten bij het veld en juist in de mail', async ({ page }) => {
  const email = uniqueEmail('bus');
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await expect(page.getByTestId('poster-preview')).toContainText('50:00');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await expect(page.getByLabel('Voornaam')).toHaveAttribute('autocomplete', 'given-name');
  await expect(page.getByLabel('Familienaam')).toHaveAttribute('autocomplete', 'family-name');
  await expect(page.getByLabel('Straat')).toHaveAttribute('autocomplete', 'address-line1');
  const bus = page.getByLabel('Bus of toevoeging');
  await expect(bus).toHaveAttribute('maxlength', '10');
  await expect(bus).toHaveAttribute('placeholder', 'bus 3');
  await page.getByLabel('Land').selectOption('NL');
  await expect(bus).toHaveAttribute('placeholder', 'A of 2-hoog');
  await page.getByLabel('Land').selectOption('BE');

  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Straat').fill('Kerkstraat');
  await page.getByLabel('Huisnummer').fill('twaalf');
  await page.getByLabel('Postcode').fill('3500');
  await page.getByLabel('Gemeente').fill('Hasselt');
  await page.getByLabel(/algemene voorwaarden/).check();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await expect(page.locator('#billing\\.firstName-err')).toHaveText('Vul een voornaam in.');
  await expect(page.locator('#billing\\.lastName-err')).toHaveText('Vul een familienaam in.');
  await expect(page.locator('#billing\\.houseNumber-err')).toContainText('cijfer');
  await expect(page.locator('#billing\\.addition-err')).toHaveCount(0);

  await page.getByLabel('Voornaam').fill('Test');
  await page.getByLabel('Familienaam').fill('Van den Voorbeeld');
  await page.getByLabel('Huisnummer').fill('12');
  await bus.fill('3');
  await page.getByRole('button', { name: /Betalen/ }).click();
  await page.getByRole('button', { name: 'Betaald', exact: true }).click();
  await expectPaid(page);
  const mail = await waitForMail((m) => m.to === email && m.type === 'bestelbevestiging');
  expect(mail.text).toContain('Test Van den Voorbeeld');
  expect(mail.text).toContain('Kerkstraat 12 bus 3');
});

test('webhook met onbekend id antwoordt 200', async ({ request }) => {
  const res = await request.post('/api/webhooks/mollie', { form: { id: 'tr_onbekend123' } });
  expect(res.status()).toBe(200);
});

test('bestelpagina zonder geldig token is niet zichtbaar', async ({ page }) => {
  const res = await page.goto('/bestelling/TP-2026-00003?t=fout');
  expect(res?.status()).toBe(404);
});

test('formulier toont fouten bij ontbrekende gegevens', async ({ page }) => {
  await page.goto('/maak');
  await page.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
  await page.getByRole('button', { name: 'Bestellen' }).click();
  await page.getByRole('button', { name: /Betalen/ }).click();
  await expect(page.locator('p[role=alert]')).toContainText('gemarkeerde velden');
  await expect(page.locator('#email-err')).toBeVisible();
});

/** Price brief 14 December 2026: three orders up to the fake payment, with the new prices. */
test.describe('prijsopdracht 14 december: bestellen tot de nepbetaling', () => {
  // Own test address: the shop allows 20 orders per hour per visitor (app/actions/checkout.ts), and the other tests in this
  // file already use most of that on desktop and mobile together.
  test.use({ extraHTTPHeaders: { 'x-forwarded-for': `198.18.0.${1 + Math.floor(Math.random() * 250)}` } });
  test('poster 30 × 40 mat zonder lijst: € 45', async ({ page }) => {
    await orderUntilPayment(page, {
      total: '€ 45',
      design: async (p) => {
        await p.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
        await expect(p.getByTestId('poster-preview')).toContainText('50:00');
        await expect(p.getByRole('group', { name: 'Papier' }).getByRole('button', { name: 'Mat' })).toHaveAttribute('aria-pressed', 'true');
      },
    });
    await page.getByRole('button', { name: 'Betaald', exact: true }).click();
    await expectPaid(page);
  });

  test('ingelijst 50 × 70 (naturel hout, zijdeglans): € 149, zonder meerprijs voor zijdeglans', async ({ page }) => {
    await orderUntilPayment(page, {
      total: '€ 149',
      design: async (p) => {
        await p.getByTestId('bestand').setInputFiles('tests/fixtures/loop-10k.gpx');
        await expect(p.getByTestId('poster-preview')).toContainText('50:00');
        await p.getByRole('group', { name: 'Formaat' }).getByRole('button', { name: '50 × 70 cm' }).click();
        await p.getByRole('group', { name: 'Lijst' }).getByRole('button', { name: 'Naturel hout' }).click();
        await expect(p.getByTestId('lijst-meerprijs')).toContainText('+ € 94');
        await expect(p.getByTestId('lijst-meerprijs')).toContainText('Groot formaat, klaar om op te hangen.');
        await p.getByRole('group', { name: 'Papier' }).getByRole('button', { name: 'Zijdeglans', exact: true }).click();
      },
      overview: async (p) => {
        await expect(p.getByTestId('overzicht')).toContainText('Zijdeglans');
        await expect(p.getByTestId('overzicht')).not.toContainText('Zijdeglanspapier');
      },
    });
  });

  test('meerdere routes: zelfde prijs als één route, geen meerprijs zichtbaar', async ({ page }) => {
    const TRIATHLON = ['triatlon-1-zwemmen.gpx', 'triatlon-2-fietsen.gpx', 'triatlon-3-lopen.gpx'].map((f) => `tests/fixtures/${f}`);
    await orderUntilPayment(page, {
      total: '€ 45',
      design: async (p) => {
        await p.getByTestId('routekeuze').getByRole('button', { name: 'Meerdere routes' }).click();
        await p.getByRole('group', { name: 'Soort' }).getByRole('button', { name: 'Onderdelen van één wedstrijd' }).click();
        await p.getByTestId('bestand').setInputFiles(TRIATHLON);
        await expect(p.getByTestId('onderdeel')).toHaveCount(3);
        await expect(p.getByTestId('prijs-volgt-uitleg')).toHaveCount(0);
      },
      overview: async (p) => {
        await expect(p.getByTestId('overzicht')).toContainText('Poster 30 × 40 cm');
        await expect(p.getByTestId('overzicht')).not.toContainText('Meerdere routes');
      },
    });
  });
});

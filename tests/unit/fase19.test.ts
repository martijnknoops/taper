import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { render } from '@react-email/render';
import sharp from 'sharp';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER } from '@/db/client';
import { ContactConfirmation } from '@/emails/ContactMails';
import { GiftCardMail } from '@/emails/GiftCardMails';
import { MAIL_LOGO } from '@/emails/Layout';
import { emailAssetUrl } from '@/lib/email/assets';
import { siteUrl } from '@/lib/email/send';
import { parseEnv, resetEnvCache } from '@/lib/env';
import { withoutPaintOrder } from '@/lib/gift-cards/pdf';

/** Phase 19: logo in the mails and on the gift card PDF, and the migration for the split names. */

let restore: (() => void) | undefined;
afterEach(() => {
  restore?.();
  restore = undefined;
});
function withEnv(vars: Record<string, string | undefined>) {
  const old = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const set = (v: Record<string, string | undefined>) => {
    for (const [k, x] of Object.entries(v)) {
      if (x === undefined) delete process.env[k];
      else process.env[k] = x;
    }
    resetEnvCache();
  };
  set(vars);
  return () => set(old);
}

const contactMail = () =>
  createElement(ContactConfirmation, {
    siteUrl: siteUrl(),
    name: 'Test Persoon',
    firstName: 'Test',
    lastName: 'Persoon',
    email: 'test@voorbeeld.test',
    subject: 'Iets anders',
    orderNumber: '',
    organisation: '',
    message: 'Hallo',
  });
const logoTags = (html: string) => html.match(/<img[^>]*>/g) ?? [];

describe('logo in de mails', () => {
  it('op een preview: logo van het publieke adres, knoppen en links naar de preview', async () => {
    restore = withEnv({ NEXT_PUBLIC_SITE_URL: undefined, VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'taper-git-test.vercel.app' });
    expect(siteUrl()).toBe('https://taper-git-test.vercel.app');
    const html = await render(
      createElement(GiftCardMail, {
        d: {
          siteUrl: siteUrl(),
          amountCents: 5000,
          buyerName: 'Test Koper',
          buyerFirstName: 'Test',
          recipientName: 'Lotte Ontvanger',
          recipientFirstName: 'Lotte',
          message: null,
          code: 'TAPER-BON-AB12-CD34',
          expiresOn: '2028-12-18',
        },
        to: 'ontvanger',
      }),
    );
    const imgs = logoTags(html);
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toContain('src="https://www.taper.be/logo/taper-logo-mail.png"');
    expect(imgs[0]).toContain('alt="Taper"');
    expect(html).not.toContain('vercel.app/logo');
    expect(html).toContain('href="https://taper-git-test.vercel.app/maak"');
  });

  it('lokaal: nooit een logo van localhost; EMAIL_ASSET_URL kan het adres wijzigen', async () => {
    const local = logoTags(await render(contactMail()))[0]!;
    expect(local).toMatch(/src="https:\/\/www\.taper\.be\/logo\/taper-logo-mail\.png"/);
    expect(local).not.toContain('localhost');
    restore = withEnv({ EMAIL_ASSET_URL: 'https://beelden.voorbeeld.test/' });
    expect(emailAssetUrl(MAIL_LOGO.path)).toBe('https://beelden.voorbeeld.test/logo/taper-logo-mail.png');
  });

  it('geen getypte "TAPER" naast een icoon meer: één beeld met het volledige logo', async () => {
    const html = await render(contactMail());
    expect(html).not.toContain('taper-icoon');
    expect(html).not.toMatch(/>\s*TAPER\s*</);
  });

  it('de PNG bestaat, is geen SVG en is twee keer zo groot als hij getoond wordt', async () => {
    const file = path.join(process.cwd(), 'public', MAIL_LOGO.path);
    const meta = await sharp(file).metadata();
    expect(meta.format).toBe('png');
    expect({ w: meta.width, h: meta.height }).toEqual({ w: MAIL_LOGO.width * 2, h: MAIL_LOGO.height * 2 });
    // Same proportions as the logo SVG (viewBox 719 × 150), within half a pixel.
    expect(Math.abs((MAIL_LOGO.height * 719) / 150 - MAIL_LOGO.width)).toBeLessThan(0.5);
  });

  it('waarschuwt als het adres voor beelden of knoppen niet publiek is', () => {
    expect(parseEnv({}).warnings.join(' ')).not.toContain('EMAIL_ASSET_URL');
    for (const url of ['http://localhost:3000', 'https://taper-git-x.vercel.app', 'http://www.taper.be'])
      expect(parseEnv({ EMAIL_ASSET_URL: url }).warnings.join(' ')).toContain('EMAIL_ASSET_URL');
    const prod = (url: string) =>
      parseEnv({ VERCEL: '1', VERCEL_ENV: 'production', NEXT_PUBLIC_SITE_URL: url }).warnings.join(' ');
    expect(prod('http://localhost:3000')).toContain('knoppen in de mails');
    expect(prod('https://www.taper.be')).not.toContain('knoppen in de mails');
  });
});

describe('logo op de cadeaubon-PDF', () => {
  const svg = fs.readFileSync(path.join(process.cwd(), 'public', 'logo', 'taper-logo-op-geel-transparant.svg'), 'utf8');

  it('tekent eerst de gele rand en dan de letters, zonder paint-order', () => {
    expect(svg).toContain('paint-order="stroke"');
    const out = withoutPaintOrder(svg);
    expect(out).not.toContain('paint-order');
    const word = out.match(/<path(?![^>]*opacity)[^>]*>/g)!;
    expect(word).toHaveLength(2);
    expect(word[0]).toMatch(/fill="none".*stroke="#ffd400".*stroke-width="9"/);
    expect(word[1]).toContain('fill="#16213a"');
    expect(word[1]).not.toContain('stroke');
    // Same shape in both, and the chevrons stay as they were.
    expect(word[0]!.match(/ d="[^"]*"/)![0]).toBe(word[1]!.match(/ d="[^"]*"/)![0]);
    expect(out.match(/opacity=/g)).toEqual(svg.match(/opacity=/g));
  });

  it('laat een SVG zonder paint-order ongemoeid', () => {
    const plain = '<svg><path d="M0 0H1" fill="#000" stroke="#fff"/></svg>';
    expect(withoutPaintOrder(plain)).toBe(plain);
  });
});

describe('migratie 0008', () => {
  it('bestaande cadeaubonnen en contactaanvragen: de hele naam in de voornaam, niets gegokt', async () => {
    const pg = new PGlite();
    const files = fs.readdirSync(MIGRATIONS_FOLDER).filter((f) => f.endsWith('.sql')).sort();
    const run = async (file: string) => {
      for (const s of fs.readFileSync(path.join(MIGRATIONS_FOLDER, file), 'utf8').split('--> statement-breakpoint')) await pg.exec(s);
    };
    for (const f of files.filter((f) => f < '0008')) await run(f);
    await pg.query(
      `INSERT INTO gift_cards (access_token, amount_cents, buyer_name, buyer_email, recipient_name, send_to, valid_months) VALUES ('t', 5000, ' Jan Van den Voorbeeld ', 'k@voorbeeld.test', 'Anne Marie', 'koper', 24)`,
    );
    await pg.query(`INSERT INTO contact_requests (name, organisation, email) VALUES ('Test Persoon', '', 'c@voorbeeld.test')`);
    await run(files.find((f) => f.startsWith('0008'))!);
    const card = (await pg.query('SELECT * FROM gift_cards')).rows[0];
    expect(card).toMatchObject({
      buyer_name: ' Jan Van den Voorbeeld ',
      buyer_first_name: 'Jan Van den Voorbeeld',
      buyer_last_name: '',
      recipient_first_name: 'Anne Marie',
      recipient_last_name: '',
    });
    expect((await pg.query('SELECT * FROM contact_requests')).rows[0]).toMatchObject({
      name: 'Test Persoon',
      first_name: 'Test Persoon',
      last_name: '',
    });
    await pg.close();
  });
});

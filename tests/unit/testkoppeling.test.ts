import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { emailLog, mockPayments, orders, payments } from '@/db/schema';
import { env, parseEnv, resetEnvCache } from '@/lib/env';
import { BYPASS_PARAM, bypassApplies, redactUrl, webhookUrl } from '@/lib/webhooks';
import { sendEmail } from '@/lib/email/send';
import { outboxDir } from '@/lib/integrations/email/mock';
import { mockStorageProvider } from '@/lib/integrations/storage/mock';
import { assertPaymentsAvailable, createOrder, PaymentStartError, startPayment } from '@/lib/orders/checkout';
import { checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { confirmationWord, migrationJournal, migrationNames, parseTarget, pendingMigrations, pickMigrationUrl } from '@/db/remote';
import { databaseLabelText, describeDatabaseUrl, supabaseProjectRef } from '@/lib/db-label';
import { MIGRATIONS_FOLDER } from '@/db/client';
import { ContactInternal } from '@/emails/ContactMails';

vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => unknown) => void fn() }));

/** Phase 12, part C: test link on a Vercel preview (mails in the database, webhook bypass, no disk, fake payments). */
const SECRET = 'bypass-geheim-voor-de-test-0123456789';
const BASE = { NEXT_PUBLIC_SITE_URL: 'https://taper-preview.example' };

function withEnv(vars: Record<string, string | undefined>) {
  const old: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    old[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetEnvCache();
  return () => {
    for (const [k, v] of Object.entries(old)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetEnvCache();
  };
}

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
  vi.unstubAllGlobals();
});

describe('webhook-URL met de bypass van Vercel', () => {
  it('zonder geheim: gewone URL', () => {
    expect(webhookUrl('/api/webhooks/mollie', parseEnv(BASE))).toBe('https://taper-preview.example/api/webhooks/mollie');
  });

  it('op een preview met geheim: parameter x-vercel-protection-bypass', () => {
    const e = parseEnv({ ...BASE, VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_AUTOMATION_BYPASS_SECRET: SECRET });
    const u = new URL(webhookUrl('/api/webhooks/mollie', e));
    expect(u.pathname).toBe('/api/webhooks/mollie');
    expect(u.searchParams.get(BYPASS_PARAM)).toBe(SECRET);
    expect(bypassApplies(e)).toBe(true);
  });

  it('nooit in productie, ook niet als het geheim er is', () => {
    const e = parseEnv({ ...BASE, VERCEL: '1', VERCEL_ENV: 'production', VERCEL_AUTOMATION_BYPASS_SECRET: SECRET });
    expect(webhookUrl('/api/webhooks/mollie', e)).not.toContain(BYPASS_PARAM);
    expect(bypassApplies(e)).toBe(false);
  });

  it('redactUrl verbergt het geheim en een token', () => {
    const shown = redactUrl(`https://x.example/api/webhooks/gelato?${BYPASS_PARAM}=${SECRET}&token=abc`);
    expect(shown).not.toContain(SECRET);
    expect(shown).not.toContain('abc');
    expect(shown).toContain('***');
  });

  it('de waarschuwingen en de systeemgegevens bevatten de waarde nooit', () => {
    const e = parseEnv({ ...BASE, VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_AUTOMATION_BYPASS_SECRET: SECRET });
    expect(JSON.stringify(e.warnings)).not.toContain(SECRET);
    expect(JSON.stringify(e.platform)).not.toContain(SECRET);
  });

  it('de betaling krijgt de webhook-URL met bypass (nep-Mollie bewaart ze in de database, niet in een log)', async () => {
    restore = withEnv({ VERCEL_ENV: 'preview', VERCEL_AUTOMATION_BYPASS_SECRET: SECRET });
    const logs: string[] = [];
    const spies = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a) => void logs.push(a.join(' '))));
    const order = await createOrder(checkoutSchema.parse(checkoutInput()));
    const { checkoutUrl } = await startPayment(order.id);
    const db = await getDb();
    const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));
    const [mp] = await db.select().from(mockPayments).where(eq(mockPayments.id, p!.molliePaymentId));
    expect(new URL(mp!.webhookUrl!).searchParams.get(BYPASS_PARAM)).toBe(SECRET);
    expect(checkoutUrl).not.toContain(SECRET);
    expect(logs.join('\n')).not.toContain(SECRET);
    spies.forEach((s) => s.mockRestore());
  });
});

describe('Vercel-preview en productie', () => {
  it('nep-betaalpagina: lokaal en op een preview wel, in productie op Vercel nooit', () => {
    expect(parseEnv({}).mockCheckoutAllowed).toBe(true);
    expect(parseEnv({ VERCEL: '1', VERCEL_ENV: 'preview' }).mockCheckoutAllowed).toBe(true);
    expect(parseEnv({ VERCEL: '1', VERCEL_ENV: 'production' }).mockCheckoutAllowed).toBe(false);
    expect(parseEnv({ VERCEL: '1', VERCEL_ENV: 'preview', SITE_MODE: 'etalage' }).mockCheckoutAllowed).toBe(false);
    // With a real Mollie test key the fake page is never used.
    expect(parseEnv({ VERCEL: '1', VERCEL_ENV: 'preview', PAYMENTS_MODE: 'test', MOLLIE_API_KEY: 'test_abc' }).mockCheckoutAllowed).toBe(false);
  });

  it('in productie met nepbetalingen kan niemand bestellen', async () => {
    restore = withEnv({ VERCEL: '1', VERCEL_ENV: 'production', DATABASE_URL: undefined });
    expect(() => assertPaymentsAvailable()).toThrow(PaymentStartError);
    await expect(createOrder(checkoutSchema.parse(checkoutInput()))).rejects.toThrow(PaymentStartError);
  });

  it('zonder NEXT_PUBLIC_SITE_URL gebruikt een preview de branch-URL van Vercel', () => {
    expect(parseEnv({ VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'taper-git-fase-12.vercel.app' }).NEXT_PUBLIC_SITE_URL).toBe('https://taper-git-fase-12.vercel.app');
    expect(parseEnv({ VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'x.vercel.app', NEXT_PUBLIC_SITE_URL: 'https://eigen.example' }).NEXT_PUBLIC_SITE_URL).toBe('https://eigen.example');
  });

  it('waarschuwt op Vercel als database, opslag of APP_SECRET ontbreekt (zonder waarden)', () => {
    const w = parseEnv({ VERCEL: '1', VERCEL_ENV: 'preview' }).warnings.join(' ');
    expect(w).toMatch(/DATABASE_URL/);
    expect(w).toMatch(/Supabase Storage/);
    expect(w).toMatch(/APP_SECRET/);
    expect(parseEnv({ VERCEL: '1', VERCEL_ENV: 'production', SITE_MODE: 'etalage' }).warnings.join(' ')).not.toMatch(/DATABASE_URL/);
  });
});

describe('niets naar het bestandssysteem op Vercel', () => {
  it('nepmail: op Vercel geen bestand in de outbox, wel in de database met voorbeeld', async () => {
    restore = withEnv({ VERCEL: '1', VERCEL_ENV: 'preview' });
    const before = fs.existsSync(outboxDir()) ? fs.readdirSync(outboxDir()).length : 0;
    const r = await sendEmail({
      type: 'contact_intern',
      to: 'intern@taper.test',
      subject: 'Test op de preview',
      element: ContactInternal({ siteUrl: 'https://x.example', adminUrl: 'https://x.example/beheer', name: 'Test Persoon', firstName: 'Test', lastName: 'Persoon', subject: 'Iets anders', orderNumber: '', organisation: 'Testclub', email: 'club@voorbeeld.test', message: 'Hallo' }),
      idempotencyKey: `preview-${Date.now()}`,
    });
    expect(r.status).toBe('mock');
    const after = fs.existsSync(outboxDir()) ? fs.readdirSync(outboxDir()).length : 0;
    expect(after).toBe(before);
    const db = await getDb();
    const [row] = await db.select().from(emailLog).where(eq(emailLog.id, r.logId!));
    expect(row!.previewHtml).toContain('Testclub');
    expect(row!.previewText).toContain('Hallo');
  });

  it('nepmail lokaal: nog altijd ook een bestand (voor de e2e-tests)', async () => {
    const before = fs.existsSync(outboxDir()) ? fs.readdirSync(outboxDir()).length : 0;
    await sendEmail({
      type: 'contact_intern',
      to: 'intern@taper.test',
      subject: 'Lokaal',
      element: ContactInternal({ siteUrl: 'https://x.example', adminUrl: 'https://x.example/beheer', name: 'Test Persoon', firstName: 'Test', lastName: 'Persoon', subject: 'Iets anders', orderNumber: '', organisation: 'Club', email: 'c@voorbeeld.test', message: 'x' }),
      idempotencyKey: `lokaal-${Date.now()}`,
    });
    expect(fs.readdirSync(outboxDir()).length).toBeGreaterThan(before);
  });

  it('bestandsopslag zonder Supabase weigert op Vercel in plaats van naar schijf te schrijven', async () => {
    restore = withEnv({ VERCEL: '1', VERCEL_ENV: 'preview' });
    const target = path.join(env().dataDir, 'files', 'preview-test.pdf');
    await expect(mockStorageProvider.put('preview-test.pdf', new Uint8Array([1, 2, 3]), 'application/pdf')).rejects.toThrow(/Supabase Storage/);
    expect(fs.existsSync(target)).toBe(false);
  });
});

describe('nep-betaalpagina op de preview (achter de login van Vercel)', () => {
  it('als de webhook-aanroep tegengehouden wordt (401), wordt de betaling toch verwerkt', async () => {
    restore = withEnv({ VERCEL_ENV: 'preview' });
    const order = await createOrder(checkoutSchema.parse(checkoutInput()));
    await startPayment(order.id);
    const db = await getDb();
    const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Authentication Required', { status: 401 })));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { POST } = await import('@/app/dev/betaling/kies/route');
    const form = new URLSearchParams({ id: p!.molliePaymentId, keuze: 'paid' });
    const res = await POST(new Request('http://localhost:3000/dev/betaling/kies', { method: 'POST', body: form, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }));
    expect(res.status).toBe(303);
    const [o] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(o!.status).toBe('betaald');
    const confirmations = await db.select().from(emailLog).where(and(eq(emailLog.orderId, order.id), eq(emailLog.type, 'bestelbevestiging')));
    expect(confirmations).toHaveLength(1);
  });

  it('bestaat niet in productie op Vercel', async () => {
    restore = withEnv({ VERCEL: '1', VERCEL_ENV: 'production', DATABASE_URL: undefined });
    const { POST } = await import('@/app/dev/betaling/kies/route');
    const res = await POST(new Request('http://localhost:3000/dev/betaling/kies', { method: 'POST', body: new URLSearchParams({ id: 'tr_mock_x', keuze: 'paid' }) }));
    expect(res.status).toBe(404);
  });
});

describe('migraties op Supabase, preview en productie (npm run db:migrate:remote, niet uitgevoerd)', () => {
  // Generated test values: fake project refs (20 characters) and passwords, no real projects.
  const PREVIEW_REF = 'aaaaaaaaaaaaaaaaaaaa';
  const PROD_REF = 'bbbbbbbbbbbbbbbbbbbb';
  const session = (ref: string, port = 5432) => `postgresql://postgres.${ref}:geheim@aws-0-eu-west-1.pooler.supabase.com:${port}/postgres`;
  const direct = (ref: string) => `postgresql://postgres:geheim@db.${ref}.supabase.co:5432/postgres`;

  it('doel is verplicht: alleen preview of productie', () => {
    expect(parseTarget([])).toMatchObject({ ok: false });
    expect(parseTarget(['--doel=test'])).toMatchObject({ ok: false });
    expect(parseTarget(['--doel=live'])).toMatchObject({ ok: false });
    expect(parseTarget(['--doel=preview'])).toEqual({ ok: true, target: 'preview' });
    expect(parseTarget(['--doel', 'productie'])).toEqual({ ok: true, target: 'productie' });
    expect(parseTarget(['--doel=PRODUCTIE'])).toEqual({ ok: true, target: 'productie' });
  });

  it('preview: eigen variabele, anders terugval op DATABASE_MIGRATION_URL', () => {
    expect(pickMigrationUrl('preview', { DATABASE_MIGRATION_URL_PREVIEW: session(PREVIEW_REF), DATABASE_MIGRATION_URL: direct(PROD_REF) })).toMatchObject({
      ok: true,
      target: 'preview',
      host: 'aws-0-eu-west-1.pooler.supabase.com',
      ref: PREVIEW_REF,
      source: 'DATABASE_MIGRATION_URL_PREVIEW',
    });
    expect(pickMigrationUrl('preview', { DATABASE_MIGRATION_URL: direct(PREVIEW_REF) })).toMatchObject({
      ok: true,
      host: `db.${PREVIEW_REF}.supabase.co`,
      ref: PREVIEW_REF,
      source: 'DATABASE_MIGRATION_URL',
    });
  });

  it('productie: alleen DATABASE_MIGRATION_URL_PRODUCTIE, nooit een terugval', () => {
    expect(pickMigrationUrl('productie', { DATABASE_MIGRATION_URL_PRODUCTIE: session(PROD_REF), DATABASE_MIGRATION_URL_PREVIEW: session(PREVIEW_REF) })).toMatchObject({
      ok: true,
      target: 'productie',
      ref: PROD_REF,
      source: 'DATABASE_MIGRATION_URL_PRODUCTIE',
    });
    // The old variable or the preview variable never count for production.
    expect(pickMigrationUrl('productie', { DATABASE_MIGRATION_URL: session(PROD_REF) })).toMatchObject({ ok: false });
    expect(pickMigrationUrl('productie', { DATABASE_MIGRATION_URL_PREVIEW: session(PROD_REF) })).toMatchObject({ ok: false });
  });

  it('ontbrekende of ongeldige variabele: stoppen met uitleg', () => {
    const missingPreview = pickMigrationUrl('preview', {});
    expect(missingPreview).toMatchObject({ ok: false });
    expect(!missingPreview.ok && missingPreview.error).toContain('DATABASE_MIGRATION_URL_PREVIEW');
    const missingProd = pickMigrationUrl('productie', {});
    expect(!missingProd.ok && missingProd.error).toContain('DATABASE_MIGRATION_URL_PRODUCTIE');
    expect(pickMigrationUrl('preview', { DATABASE_MIGRATION_URL_PREVIEW: 'geen url' })).toMatchObject({ ok: false });
    expect(pickMigrationUrl('preview', { DATABASE_MIGRATION_URL_PREVIEW: '   ' })).toMatchObject({ ok: false });
  });

  it('weigert de transaction pooler (6543), voor beide doelen', () => {
    expect(pickMigrationUrl('preview', { DATABASE_MIGRATION_URL_PREVIEW: session(PREVIEW_REF, 6543) })).toMatchObject({ ok: false });
    expect(pickMigrationUrl('preview', { DATABASE_MIGRATION_URL: session(PREVIEW_REF, 6543) })).toMatchObject({ ok: false });
    expect(pickMigrationUrl('productie', { DATABASE_MIGRATION_URL_PRODUCTIE: session(PROD_REF, 6543) })).toMatchObject({ ok: false });
  });

  it('productie die naar het preview-project wijst: geweigerd', () => {
    expect(pickMigrationUrl('productie', { DATABASE_MIGRATION_URL_PRODUCTIE: direct(PREVIEW_REF), DATABASE_MIGRATION_URL_PREVIEW: session(PREVIEW_REF) })).toMatchObject({ ok: false });
    expect(pickMigrationUrl('productie', { DATABASE_MIGRATION_URL_PRODUCTIE: session(PREVIEW_REF), DATABASE_MIGRATION_URL: session(PREVIEW_REF) })).toMatchObject({ ok: false });
  });

  it('nooit het wachtwoord in een resultaat of foutmelding', () => {
    for (const r of [
      pickMigrationUrl('preview', { DATABASE_MIGRATION_URL_PREVIEW: session(PREVIEW_REF, 6543) }),
      pickMigrationUrl('productie', { DATABASE_MIGRATION_URL_PRODUCTIE: direct(PREVIEW_REF), DATABASE_MIGRATION_URL_PREVIEW: direct(PREVIEW_REF) }),
    ])
      expect(JSON.stringify(r)).not.toContain('geheim');
    const ok = pickMigrationUrl('preview', { DATABASE_MIGRATION_URL_PREVIEW: session(PREVIEW_REF) });
    expect(JSON.stringify({ ...ok, url: undefined })).not.toContain('geheim');
    expect(databaseLabelText(describeDatabaseUrl(session(PREVIEW_REF)))).toBe(`aws-0-eu-west-1.pooler.supabase.com (project ${PREVIEW_REF})`);
    expect(databaseLabelText(describeDatabaseUrl(session(PREVIEW_REF)))).not.toContain('geheim');
    expect(supabaseProjectRef(`https://${PROD_REF}.supabase.co`)).toBe(PROD_REF);
  });

  it('bevestiging: "ja" voor preview, "productie" voluit voor productie', () => {
    expect(confirmationWord('preview')).toBe('ja');
    expect(confirmationWord('productie')).toBe('productie');
  });

  it('openstaande migraties: zelfde regel als drizzle (nieuwer dan de laatste created_at)', () => {
    const journal = migrationJournal();
    expect(pendingMigrations(journal, null)).toEqual(migrationNames());
    expect(pendingMigrations(journal, journal.at(-1)!.when)).toEqual([]);
    expect(pendingMigrations(journal, journal.at(-2)!.when)).toEqual([journal.at(-1)!.tag]);
  });

  it('alle migratiebestanden staan in het journaal, in volgorde', () => {
    const files = fs.readdirSync(MIGRATIONS_FOLDER).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, '')).sort();
    expect(migrationNames()).toEqual(files);
  });

  it('dezelfde migraties lopen foutloos op een lege database (PGlite, zelfde SQL als Supabase)', async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const client = new PGlite();
    await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS_FOLDER });
    const r = await client.query<{ n: number }>('select count(*)::int as n from drizzle.__drizzle_migrations');
    expect(r.rows[0]!.n).toBe(migrationNames().length);
    const tables = await client.query<{ t: string }>("select table_name as t from information_schema.tables where table_schema = 'public'");
    expect(tables.rows.map((x) => x.t)).toEqual(expect.arrayContaining(['orders', 'email_log', 'payments', 'settings']));
    // Twice is safe: already applied migrations are skipped.
    await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS_FOLDER });
    await client.close();
  });
});

function checkoutInput() {
  const config = demoPosterConfig('half');
  return {
    design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
    email: 'koper@voorbeeld.test',
    phone: '',
    billing: { firstName: 'Test', lastName: 'Koper', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
    isGift: false,
    acceptTerms: true,
  };
}

describe('schrijfacties naar schijf: alleen op bewaakte plekken', () => {
  it('elke fs-schrijfactie in app/, lib/, db/ en components/ staat in een bestand dat op Vercel weigert of overslaat', () => {
    const guarded = new Set(['db/client.ts', 'lib/integrations/email/mock.ts', 'lib/integrations/storage/mock.ts', 'lib/security/tokens.ts']);
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name);
        if (f.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f.name) && /\b(writeFile|writeFileSync|appendFile|appendFileSync|mkdir|mkdirSync|createWriteStream|rmSync|unlinkSync)\s*\(/.test(fs.readFileSync(p, 'utf8')))
          found.add(path.relative(process.cwd(), p).split(path.sep).join('/'));
      }
    };
    for (const d of ['app', 'lib', 'db', 'components']) walk(d);
    expect([...found].sort()).toEqual([...guarded].sort());
    for (const f of guarded) expect(fs.readFileSync(f, 'utf8'), f).toMatch(/platform\.vercel|outboxFilesEnabled/);
  });
});

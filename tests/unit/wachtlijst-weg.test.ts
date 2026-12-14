import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { isRemovedWaitlistPath } from '@/proxy';

/** Phase 11: the waiting list and the socks are gone (docs/opdrachten/fase-11-zone3-meerdere-routes.md, part A). */
const ROOT = process.cwd();
const FOLDERS = ['app', 'components', 'lib', 'emails'];
const FORBIDDEN = /wachtlijst|waitlist|sign_up|sok/i;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return files(p);
    return /\.(tsx?|json|css|md)$/.test(d.name) ? [p] : [];
  });
}

describe('zoektest: geen wachtlijst of sokken meer', () => {
  it.each(FOLDERS)('niets in %s/', (folder) => {
    const hits: string[] = [];
    for (const f of files(path.join(ROOT, folder))) {
      fs.readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (FORBIDDEN.test(line)) hits.push(`${path.relative(ROOT, f)}:${i + 1}: ${line.trim().slice(0, 100)}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it('ook niet in een bestands- of mapnaam', () => {
    for (const folder of FOLDERS) for (const f of files(path.join(ROOT, folder))) expect(path.relative(ROOT, f)).not.toMatch(FORBIDDEN);
  });
});

describe('/wachtlijst stuurt door', () => {
  it.each(['/wachtlijst', '/wachtlijst/bevestig', '/wachtlijst/afmelden'])('%s', (p) => expect(isRemovedWaitlistPath(p)).toBe(true));
  it.each(['/', '/wachtlijsten', '/zone-2'])('%s niet', (p) => expect(isRemovedWaitlistPath(p)).toBe(false));
});

describe('migratie 0002: tabel waitlist weg, mails die alleen bij de wachtlijst horen weg', () => {
  const dir = path.join(ROOT, 'db', 'migrations');
  const run = async (db: PGlite, file: string) => {
    for (const stmt of fs.readFileSync(path.join(dir, file), 'utf8').split('--> statement-breakpoint')) if (stmt.trim()) await db.exec(stmt);
  };

  it('verwijdert alleen wat bij de wachtlijst hoort', async () => {
    const db = new PGlite();
    await run(db, '0000_init.sql');
    await run(db, '0001_fase9_instellingen.sql');
    const w = await db.query<{ id: string }>(
      `INSERT INTO waitlist (email, source, consent_text, confirm_token, unsubscribe_token) VALUES ('lijst@voorbeeld.test', 'home', 'test', 'c', 'u') RETURNING id`,
    );
    const c = await db.query<{ id: string }>(`INSERT INTO contact_requests (name, organisation, email) VALUES ('A', 'B', 'club@voorbeeld.test') RETURNING id`);
    const mail = (key: string, type: string, waitlistId: string | null, contactId: string | null) =>
      db.query(`INSERT INTO email_log (waitlist_id, contact_request_id, type, recipient, subject, status, idempotency_key) VALUES ($1, $2, $3, 'x@voorbeeld.test', 's', 'mock', $4)`, [
        waitlistId,
        contactId,
        type,
        key,
      ]);
    await mail('w1', 'wachtlijst_bevestiging', w.rows[0]!.id, null);
    await mail('w2', 'wachtlijst_bevestiging', null, null); // waiting list row already deleted earlier
    await mail('c1', 'contact_intern', null, c.rows[0]!.id);
    await mail('o1', 'bestelbevestiging', null, null);

    await run(db, '0002_fase11_wachtlijst_weg.sql');

    const left = await db.query<{ idempotency_key: string }>(`SELECT idempotency_key FROM email_log ORDER BY idempotency_key`);
    expect(left.rows.map((r) => r.idempotency_key)).toEqual(['c1', 'o1']);
    const table = await db.query(`SELECT 1 FROM information_schema.tables WHERE table_name = 'waitlist'`);
    expect(table.rows).toHaveLength(0);
    const col = await db.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'email_log' AND column_name = 'waitlist_id'`);
    expect(col.rows).toHaveLength(0);
    await db.close();
  });
});

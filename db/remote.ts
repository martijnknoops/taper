import fs from 'node:fs';
import path from 'node:path';
import { MIGRATIONS_FOLDER } from './client';

/**
 * Helpers for `npm run db:migrate:remote` (scripts/migrate-remote.ts), kept separate so they can be unit tested
 * without a database.
 *
 * Supabase: migrations need a direct connection or the session pooler (port 5432); the transaction pooler (port 6543),
 * which the running app uses via DATABASE_URL, is not meant for migrations.
 * Docs (checked 14 December 2026): https://supabase.com/docs/guides/database/connecting-to-postgres
 */
export type MigrationTarget = { ok: true; url: string; host: string; source: 'DATABASE_MIGRATION_URL' | 'DATABASE_URL' } | { ok: false; error: string };

export function pickMigrationUrl(vars: { DATABASE_URL?: string; DATABASE_MIGRATION_URL?: string }): MigrationTarget {
  const fromMigration = vars.DATABASE_MIGRATION_URL?.trim();
  const raw = fromMigration || vars.DATABASE_URL?.trim();
  const source = fromMigration ? 'DATABASE_MIGRATION_URL' : 'DATABASE_URL';
  if (!raw) return { ok: false, error: 'DATABASE_MIGRATION_URL en DATABASE_URL ontbreken. Er is geen externe database om te migreren.' };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, error: `${source} is geen geldige verbindings-URL.` };
  }
  if (u.port === '6543')
    return {
      ok: false,
      error: `${source} gebruikt poort 6543 (transaction pooler). Zet DATABASE_MIGRATION_URL op de verbinding met poort 5432 (session pooler of direct) uit Supabase → Connect.`,
    };
  // The host is not secret; the password is never printed.
  return { ok: true, url: raw, host: u.hostname, source };
}

/** Migration names in order, from drizzle's journal (the same folder local PGlite uses). */
export function migrationNames(folder = MIGRATIONS_FOLDER): string[] {
  const journal = JSON.parse(fs.readFileSync(path.join(folder, 'meta', '_journal.json'), 'utf8')) as { entries: { idx: number; tag: string }[] };
  return journal.entries.sort((a, b) => a.idx - b.idx).map((e) => e.tag);
}

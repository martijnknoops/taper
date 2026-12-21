import fs from 'node:fs';
import path from 'node:path';
import { describeDatabaseUrl } from '@/lib/db-label';
import { MIGRATIONS_FOLDER } from './client';

/**
 * Helpers for `npm run db:migrate:remote -- --doel=…` (scripts/migrate-remote.ts) and scripts/check-db-access.ts, kept
 * separate so they can be unit tested without a database.
 *
 * Two Supabase projects since 21 December 2026 (docs/opdrachten/twee-databases-2026-12-21.md):
 * - preview:   DATABASE_MIGRATION_URL_PREVIEW, or the older DATABASE_MIGRATION_URL as a fallback;
 * - productie: DATABASE_MIGRATION_URL_PRODUCTIE only. Never a fallback, so production is never reached by accident.
 * DATABASE_URL is never used for migrations any more: on Vercel it points at whichever project that environment uses.
 *
 * Supabase: migrations need a direct connection or the session pooler (port 5432); the transaction pooler (port 6543),
 * which the running app uses via DATABASE_URL, is not meant for migrations.
 * Docs (checked 21 December 2026): https://supabase.com/docs/guides/database/connecting-to-postgres
 *       https://orm.drizzle.team/docs/migrations (applied migrations are tracked in drizzle.__drizzle_migrations)
 */
export const TARGETS = ['preview', 'productie'] as const;
export type Target = (typeof TARGETS)[number];

export type MigrationVars = {
  DATABASE_MIGRATION_URL_PREVIEW?: string;
  DATABASE_MIGRATION_URL_PRODUCTIE?: string;
  DATABASE_MIGRATION_URL?: string;
};

export type MigrationSource = 'DATABASE_MIGRATION_URL_PREVIEW' | 'DATABASE_MIGRATION_URL_PRODUCTIE' | 'DATABASE_MIGRATION_URL';

export type MigrationTarget =
  | { ok: true; target: Target; url: string; host: string; ref: string | null; source: MigrationSource }
  | { ok: false; error: string };

const USAGE = 'Kies een doel: npm run db:migrate:remote -- --doel=preview  of  --doel=productie';

/** Reads `--doel=preview|productie` (also `--doel preview`). Anything else: an error with the usage. */
export function parseTarget(argv: string[]): { ok: true; target: Target } | { ok: false; error: string } {
  let value: string | undefined;
  argv.forEach((a, i) => {
    if (a.startsWith('--doel=')) value = a.slice('--doel='.length);
    else if (a === '--doel') value = argv[i + 1];
  });
  if (!value) return { ok: false, error: `Geen doel opgegeven. ${USAGE}` };
  const v = value.trim().toLowerCase();
  if (!(TARGETS as readonly string[]).includes(v)) return { ok: false, error: `Onbekend doel "${value}". ${USAGE}` };
  return { ok: true, target: v as Target };
}

function previewRaw(vars: MigrationVars): { raw: string; source: MigrationSource } | null {
  const own = vars.DATABASE_MIGRATION_URL_PREVIEW?.trim();
  if (own) return { raw: own, source: 'DATABASE_MIGRATION_URL_PREVIEW' };
  const old = vars.DATABASE_MIGRATION_URL?.trim();
  return old ? { raw: old, source: 'DATABASE_MIGRATION_URL' } : null;
}

/** Same database? Compared on project ref when known, otherwise on host, port and user (never on the password). */
function sameDatabase(a: string, b: string): boolean {
  const la = describeDatabaseUrl(a);
  const lb = describeDatabaseUrl(b);
  if (!la || !lb) return false;
  if (la.ref && lb.ref) return la.ref === lb.ref;
  try {
    const [ua, ub] = [new URL(a), new URL(b)];
    return ua.hostname === ub.hostname && (ua.port || '5432') === (ub.port || '5432') && ua.username === ub.username;
  } catch {
    return false;
  }
}

export function pickMigrationUrl(target: Target, vars: MigrationVars): MigrationTarget {
  const picked =
    target === 'productie'
      ? vars.DATABASE_MIGRATION_URL_PRODUCTIE?.trim()
        ? { raw: vars.DATABASE_MIGRATION_URL_PRODUCTIE.trim(), source: 'DATABASE_MIGRATION_URL_PRODUCTIE' as const }
        : null
      : previewRaw(vars);
  if (!picked) {
    return {
      ok: false,
      error:
        target === 'productie'
          ? 'DATABASE_MIGRATION_URL_PRODUCTIE ontbreekt in .env.local. Voor productie is er bewust geen terugval.'
          : 'DATABASE_MIGRATION_URL_PREVIEW (of het oudere DATABASE_MIGRATION_URL) ontbreekt in .env.local.',
    };
  }
  const { raw, source } = picked;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, error: `${source} is geen geldige verbindings-URL.` };
  }
  if (u.port === '6543')
    return {
      ok: false,
      error: `${source} gebruikt poort 6543 (transaction pooler). Gebruik de verbinding met poort 5432 (session pooler of direct) uit Supabase → Connect.`,
    };
  // Safety net: the production URL may never point at the preview project (a copy-paste mistake in .env.local).
  const preview = previewRaw(vars);
  if (target === 'productie' && preview && sameDatabase(raw, preview.raw))
    return { ok: false, error: `DATABASE_MIGRATION_URL_PRODUCTIE wijst naar dezelfde database als ${preview.source} (preview). Gestopt.` };
  // The host and project ref are not secret; the password is never printed.
  const label = describeDatabaseUrl(raw);
  return { ok: true, target, url: raw, host: u.hostname, ref: label?.ref ?? null, source };
}

/** What has to be typed to go ahead: "ja" for preview, the full word "productie" for production. */
export function confirmationWord(target: Target): string {
  return target === 'productie' ? 'productie' : 'ja';
}

export interface JournalEntry {
  tag: string;
  /** drizzle's folderMillis: stored as created_at in drizzle.__drizzle_migrations. */
  when: number;
}

/** Migrations in order, from drizzle's journal (the same folder local PGlite uses). */
export function migrationJournal(folder = MIGRATIONS_FOLDER): JournalEntry[] {
  const journal = JSON.parse(fs.readFileSync(path.join(folder, 'meta', '_journal.json'), 'utf8')) as { entries: { idx: number; tag: string; when: number }[] };
  return journal.entries.sort((a, b) => a.idx - b.idx).map((e) => ({ tag: e.tag, when: e.when }));
}

export function migrationNames(folder = MIGRATIONS_FOLDER): string[] {
  return migrationJournal(folder).map((e) => e.tag);
}

/**
 * Migrations drizzle will still run: the same rule as drizzle's migrator, which runs every migration whose folderMillis
 * is newer than the last created_at in drizzle.__drizzle_migrations. `lastCreatedAt` null = an empty database.
 */
export function pendingMigrations(entries: JournalEntry[], lastCreatedAt: number | null): string[] {
  return entries.filter((e) => lastCreatedAt === null || lastCreatedAt < e.when).map((e) => e.tag);
}

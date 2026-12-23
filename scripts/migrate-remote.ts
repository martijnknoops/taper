/**
 * Applies migrations to a REAL database (Supabase): `npm run db:migrate:remote -- --doel=preview` or `--doel=productie`.
 * ONLY with explicit permission from Martijn (CLAUDE.md, point 4). Asks for confirmation on the terminal.
 * Docs: https://orm.drizzle.team/docs/migrations , https://supabase.com/docs/guides/database/connecting-to-postgres
 *
 * Reads .env.local itself (like `next dev` does), so the variables do not have to be exported in the shell. Which
 * variable is used per target, and why production has no fallback: db/remote.ts. The transaction pooler (6543) is refused.
 * Before asking, it shows the target, the host (never the password) and which migrations are still to run (read only).
 * Already applied migrations are skipped by drizzle (table drizzle.__drizzle_migrations), so running it twice is safe.
 */
import readline from 'node:readline/promises';
import nextEnv from '@next/env';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { MIGRATIONS_FOLDER } from '@/db/client';
import { confirmationWord, migrationJournal, parseTarget, pendingMigrations, pickMigrationUrl } from '@/db/remote';

async function lastAppliedAt(client: postgres.Sql): Promise<number | null> {
  return client.begin('read only', async (sql) => {
    const [t] = await sql`select to_regclass('drizzle.__drizzle_migrations')::text as t`;
    if (!t?.t) return null;
    const [row] = await sql`select max(created_at)::text as last from drizzle.__drizzle_migrations`;
    return row?.last ? Number(row.last) : null;
  }) as Promise<number | null>;
}

async function main() {
  const parsed = parseTarget(process.argv.slice(2));
  if (!parsed.ok) {
    console.error(parsed.error);
    process.exit(1);
  }
  // Loads .env, .env.local, ... into process.env. Values are never printed.
  nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
  const target = pickMigrationUrl(parsed.target, {
    DATABASE_MIGRATION_URL_PREVIEW: process.env.DATABASE_MIGRATION_URL_PREVIEW,
    DATABASE_MIGRATION_URL_PRODUCTIE: process.env.DATABASE_MIGRATION_URL_PRODUCTIE,
    DATABASE_MIGRATION_URL: process.env.DATABASE_MIGRATION_URL,
  });
  if (!target.ok) {
    console.error(target.error);
    process.exit(1);
  }

  const client = postgres(target.url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    const journal = migrationJournal();
    const pending = pendingMigrations(journal, await lastAppliedAt(client));
    console.log('');
    console.log(`Doel:     ${target.target.toUpperCase()}`);
    console.log(`Database: ${target.host}${target.ref ? ` (project ${target.ref})` : ''} (uit ${target.source})`);
    console.log(`Migraties in de code: ${journal.length}`);
    console.log(pending.length ? `Nog niet uitgevoerd (${pending.length}): ${pending.join(', ')}` : 'Nog niet uitgevoerd: geen. Er is niets te doen.');
    console.log('');
    if (!pending.length) return;

    const word = confirmationWord(target.target);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Migraties uitvoeren op ${target.target.toUpperCase()} (${target.host})? Typ "${word}" om door te gaan: `);
    rl.close();
    if (answer.trim().toLowerCase() !== word) {
      console.log('Afgebroken. Er is niets gewijzigd.');
      return;
    }
    // The role has a statement_timeout of 10 s for the shop (migration 0010); a migration may take longer.
    await client`set statement_timeout = 0`;
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
    const rows = await client`select count(*)::int as n from drizzle.__drizzle_migrations`;
    console.log(`Migraties uitgevoerd op ${target.target.toUpperCase()}. De database kent nu ${rows[0]?.n ?? '?'} van de ${journal.length} migraties.`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

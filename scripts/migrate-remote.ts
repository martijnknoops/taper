/**
 * Applies migrations to the REAL database (Supabase).
 * ONLY with explicit permission from Martijn (CLAUDE.md, point 4). Asks for confirmation on the terminal.
 * Docs: https://orm.drizzle.team/docs/migrations , https://supabase.com/docs/guides/database/connecting-to-postgres
 *
 * Phase 12: reads .env.local itself (like `next dev` does), so the variables do not have to be exported in the shell,
 * and uses DATABASE_MIGRATION_URL (port 5432) when set; the transaction pooler (6543) is refused (db/remote.ts).
 * Already applied migrations are skipped by drizzle (table drizzle.__drizzle_migrations), so running it twice is safe.
 */
import readline from 'node:readline/promises';
import nextEnv from '@next/env';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { MIGRATIONS_FOLDER } from '@/db/client';
import { migrationNames, pickMigrationUrl } from '@/db/remote';

async function main() {
  // Loads .env, .env.local, ... into process.env. Values are never printed.
  nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
  const target = pickMigrationUrl({ DATABASE_URL: process.env.DATABASE_URL, DATABASE_MIGRATION_URL: process.env.DATABASE_MIGRATION_URL });
  if (!target.ok) {
    console.error(target.error);
    process.exit(1);
  }
  console.log(`Database: ${target.host} (uit ${target.source})`);
  console.log(`Migraties in de code: ${migrationNames().join(', ')}`);
  console.log('Migraties die al uitgevoerd zijn, worden overgeslagen.');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Migraties uitvoeren op de ECHTE database (${target.host})? Typ "ja" om door te gaan: `);
  rl.close();
  if (answer.trim().toLowerCase() !== 'ja') {
    console.log('Afgebroken.');
    return;
  }
  const client = postgres(target.url, { prepare: false, max: 1 });
  try {
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
    const rows = await client`select count(*)::int as n from drizzle.__drizzle_migrations`;
    console.log(`Migraties uitgevoerd. De database kent nu ${rows[0]?.n ?? '?'} van de ${migrationNames().length} migraties.`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

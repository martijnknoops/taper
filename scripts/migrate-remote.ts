/**
 * Applies migrations to the REAL database (Supabase) via DATABASE_URL.
 * ONLY with explicit permission from Martijn (CLAUDE.md, point 4). Asks for confirmation on the terminal.
 * Docs: https://orm.drizzle.team/docs/migrations , https://supabase.com/docs/guides/database/connecting-to-postgres
 */
import readline from 'node:readline/promises';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { env } from '@/lib/env';
import { MIGRATIONS_FOLDER } from '@/db/client';

async function main() {
  const url = env().DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL ontbreekt. Er is geen externe database om te migreren.');
    process.exit(1);
  }
  const host = new URL(url).hostname; // the host is not secret; the password is never printed
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Migraties uitvoeren op de ECHTE database (${host})? Typ "ja" om door te gaan: `);
  rl.close();
  if (answer.trim().toLowerCase() !== 'ja') {
    console.log('Afgebroken.');
    return;
  }
  const client = postgres(url, { prepare: false, max: 1 });
  await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
  await client.end();
  console.log('Migraties uitgevoerd.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

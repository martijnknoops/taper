/**
 * Applies the migrations in db/migrations to the LOCAL PGlite database (.data/pglite).
 * Never touches Supabase: refuses when DATABASE_URL is set.
 */
import { closeDb, getDb } from '@/db/client';
import { env } from '@/lib/env';

async function main() {
  if (env().modes.database !== 'pglite') {
    console.error('DATABASE_URL is ingesteld. Dit script werkt alleen op de lokale PGlite-database. Gebruik db:migrate:remote (met toestemming).');
    process.exit(1);
  }
  await getDb(); // opening the local db applies all migrations
  console.log(`Lokale database bijgewerkt in ${env().dataDir}/pglite`);
  await closeDb();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

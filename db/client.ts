import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { env } from '@/lib/env';
import * as schema from './schema';

// Docs: https://orm.drizzle.team/docs/connect-pglite , https://orm.drizzle.team/docs/connect-supabase
// Locally (no DATABASE_URL): PGlite in .data/pglite (or in memory with TAPER_DB=memory).
// Production: Postgres via DATABASE_URL (Supabase). Same schema, same migrations.

export type Db = PgliteDatabase<typeof schema>;

export const MIGRATIONS_FOLDER = path.join(process.cwd(), 'db', 'migrations');

interface DbState {
  db: Db;
  ready: Promise<void>;
  close: () => Promise<void>;
}

const g = globalThis as unknown as { __taperDb?: DbState };

function lockPglite(dir: string) {
  // PGlite is single-process. Two processes on the same folder corrupt it, so we refuse.
  const lockFile = path.join(dir, '..', 'pglite.lock');
  try {
    const pid = Number(fs.readFileSync(lockFile, 'utf8'));
    if (pid && pid !== process.pid) {
      try {
        process.kill(pid, 0);
        throw new Error(
          `De lokale database is al open in een ander proces (pid ${pid}). Stop eerst "npm run dev" en probeer opnieuw.`,
        );
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e;
      }
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  fs.writeFileSync(lockFile, String(process.pid));
  process.once('exit', () => {
    try {
      if (fs.readFileSync(lockFile, 'utf8') === String(process.pid)) fs.unlinkSync(lockFile);
    } catch {
      /* ignore */
    }
  });
}

/**
 * Settings for Supabase's transaction pooler (port 6543). All times in seconds.
 * Docs: README of postgres.js 4 ("Connection poolers", "Canceling Queries", "Connection timeout"),
 *       https://supabase.com/docs/guides/database/connecting-to-postgres , https://github.com/supabase/supavisor/issues/1239
 * Every query ends within query_timeout + cancel_timeout, whatever the pooler does. statement_timeout cannot be set here: the
 * transaction pooler has no session to keep it in, so it is a setting of the database role (migration 0010).
 */
export const POSTGRES_OPTIONS = {
  /** Named prepared statements do not work with a transaction pooler. */
  prepare: false,
  max: 5,
  /**
   * One query at a time per connection. By default postgres.js sends the next query before the answer to the first, and
   * then Supavisor before 2.10 can lose the answer: the page hangs and the query stays "active" on ClientRead (23 December 2026).
   * Queries in Promise.all use separate connections, and wait when all of them are busy.
   */
  max_pipeline: 1,
  /** No extra query for array types when connecting (postgres.js may send another query behind it); we have no array columns. */
  fetch_types: false,
  connect_timeout: 10,
  /** Close unused connections: Vercel can pause a function for a long time, and then the connection may be dead. */
  idle_timeout: 20,
  /** Waiting for a free connection to start a transaction (query_timeout only covers separate queries). */
  queue_timeout: 10,
  /** Longer than statement_timeout (10 s), so a slow query is normally stopped by the server and its outcome is known. */
  query_timeout: 15,
  cancel_timeout: 5,
};

async function createPostgres(url: string): Promise<DbState> {
  // Loaded lazily so local development never needs the postgres driver.
  const { default: postgres } = await import('postgres');
  const { drizzle } = await import('drizzle-orm/postgres-js');
  const client = postgres(url, POSTGRES_OPTIONS);
  const db = drizzle(client, { schema }) as unknown as Db;
  return { db, ready: Promise.resolve(), close: () => client.end() };
}

function createPglite(): DbState {
  const e = env();
  // Vercel has no writable disk (phase 12): never fall back to a local database there.
  if (e.platform.vercel) throw new Error('Geen database: DATABASE_URL ontbreekt (op Vercel is er geen lokale database).');
  const inMemory = process.env.TAPER_DB === 'memory';
  const dir = path.join(e.dataDir, 'pglite');
  if (!inMemory) {
    fs.mkdirSync(dir, { recursive: true });
    lockPglite(dir);
  }
  const client = inMemory ? new PGlite() : new PGlite(dir);
  const db = drizzlePglite({ client, schema });
  // Local only: apply migrations automatically so `npm run dev` just works.
  const ready = migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, ready, close: () => client.close() };
}

let pending: Promise<DbState> | undefined;

async function state(): Promise<DbState> {
  // Showcase (SITE_MODE=etalage): never open a database, not even a local one (phase 10).
  if (env().modes.site === 'etalage') throw new Error('Geen database in de etalagemodus (SITE_MODE=etalage).');
  if (g.__taperDb) return g.__taperDb;
  if (!pending) {
    pending = (async () => {
      const e = env();
      const s = e.modes.database === 'postgres' && e.DATABASE_URL ? await createPostgres(e.DATABASE_URL) : createPglite();
      await s.ready;
      g.__taperDb = s;
      return s;
    })();
  }
  return pending;
}

/** The database. Always `await getDb()` before a query. */
export async function getDb(): Promise<Db> {
  return (await state()).db;
}

export async function closeDb(): Promise<void> {
  if (g.__taperDb) {
    await g.__taperDb.close();
    g.__taperDb = undefined;
  }
  pending = undefined;
}

export { schema };

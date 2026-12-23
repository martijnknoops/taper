import { PGlite } from '@electric-sql/pglite';
import postgres from 'postgres';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { sql as raw } from 'drizzle-orm';
import { POSTGRES_OPTIONS, getDb } from '@/db/client';
import { startPooler, type Backend } from './transaction-pooler';

/** Pages hung on production because a query was sent behind another one on the same connection (23 December 2026). */

const databases: PGlite[] = [];
async function connect(): Promise<Backend> {
  const pg = await PGlite.create();
  databases.push(pg);
  let queue = Promise.resolve();
  const backend: Backend = {
    write: (data) => void (queue = queue.then(async () => backend.ondata(Buffer.from(await pg.execProtocolRaw(data))))),
    ondata: () => {},
  };
  return backend;
}

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) await f();
});
afterAll(async () => {
  for (const pg of databases) await pg.close();
});

async function open(options: object) {
  const pooler = await startPooler(connect);
  const sql = postgres(pooler.url, { onnotice: () => {}, ...options });
  cleanup.push(pooler.close, () => sql.end({ timeout: 0 }));
  /** Like orderDetail(): more queries at the same time than there are connections. */
  const parallel = (n: number) => Promise.all(Array.from({ length: n }, (_, i) => sql.unsafe('select $1::int as n', [i]))).then((r) => r.map((x) => x[0]!.n as number));
  return { pooler, sql, parallel };
}

describe('pooler in transactiemodus', () => {
  it('nagebootst: met de oude instellingen raakt een antwoord kwijt en hangt de pagina', async () => {
    const { parallel, pooler } = await open({ prepare: false, max: 2 });
    const all = parallel(6).then(
      () => 'klaar',
      () => 'afgebroken',
    );
    expect(await Promise.race([all, new Promise((r) => setTimeout(() => r('hangt'), 6000))])).toBe('hangt');
    expect(pooler.stats.lost).toBeGreaterThan(0);
  });

  it('met onze instellingen: nooit twee queries tegelijk op één verbinding, ook met meer queries dan verbindingen', async () => {
    const { parallel, pooler, sql } = await open({ ...POSTGRES_OPTIONS, max: 2 });
    for (let i = 0; i < 5; i++) expect(await parallel(12)).toEqual(Array.from({ length: 12 }, (_, n) => n));
    const inside = await sql.begin(async (tx) => [(await tx.unsafe('select $1::int as n', [1]))[0]!.n, (await tx.unsafe('select $1::int as n', [2]))[0]!.n]);
    expect(inside).toEqual([1, 2]);
    expect(pooler.stats).toMatchObject({ lost: 0, clients: 2 });
  });

  it('een pooler die zwijgt: de query stopt vanzelf en de volgende krijgt een nieuwe verbinding', async () => {
    const { parallel, pooler } = await open({ ...POSTGRES_OPTIONS, max: 1, query_timeout: 5, cancel_timeout: 1 });
    expect(await parallel(1)).toEqual([0]);
    pooler.stats.silent = true;
    const t = Date.now();
    await expect(parallel(1)).rejects.toMatchObject({ code: 'QUERY_TIMEOUT' });
    expect(Date.now() - t).toBeLessThan(9000);
    pooler.stats.silent = false;
    expect(await parallel(1)).toEqual([0]);
    expect(pooler.stats.clients).toBe(2);
  });
});

describe('tijdslimieten', () => {
  it('elke limiet staat aan, en samen blijven ze ver onder de 300 seconden van Vercel', () => {
    const o = POSTGRES_OPTIONS;
    expect(o).toMatchObject({ prepare: false, max_pipeline: 1, fetch_types: false });
    for (const s of [o.connect_timeout, o.idle_timeout, o.queue_timeout, o.query_timeout, o.cancel_timeout]) expect(s).toBeGreaterThan(0);
    expect(o.query_timeout + o.cancel_timeout).toBeLessThanOrEqual(30);
  });

  it('migratie 0010: de server stopt een query na 10 seconden, eerder dan de site opgeeft', async () => {
    const { rows } = await (await getDb()).execute(raw`select setconfig from pg_db_role_setting where setrole = current_user::regrole`);
    expect(rows).toEqual([{ setconfig: ['statement_timeout=10s'] }]);
    expect(POSTGRES_OPTIONS.query_timeout).toBeGreaterThan(10);
  });
});

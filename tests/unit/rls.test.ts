import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER, getDb } from '@/db/client';
import { migrationNames } from '@/db/remote';
import { orders, payments } from '@/db/schema';
import { listOrders, orderDetail } from '@/lib/admin/queries';
import { setMockPaymentStatus } from '@/lib/integrations/payments/mock';
import { createOrder, startPayment } from '@/lib/orders/checkout';
import { createCode, disableCode, listCodes } from '@/lib/orders/discount';
import { EURO_1 } from './fixtures';
import { processMolliePayment } from '@/lib/orders/payments';
import { checkoutSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';

/**
 * Migration 0006: every table closed for Supabase's public API, and the shop keeps working.
 * Docs: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
 */
const run = (db: PGlite, name: string) => db.exec(fs.readFileSync(path.join(MIGRATIONS_FOLDER, `${name}.sql`), 'utf8'));

describe('op een database zoals Supabase (rollen en standaardrechten nagebouwd)', () => {
  const db = new PGlite();
  const before = migrationNames().filter((n) => n < '0006');
  const tables = async () => (await db.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by 1`)).rows.map((r) => r.t);

  beforeAll(async () => {
    // "winkel" stands for the role of the app: owner of the tables, but (stricter than Supabase) without superuser or BYPASSRLS.
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls; create role winkel;
      grant usage, create on schema public to winkel;
      grant usage on schema public to anon, authenticated, service_role;
      set role winkel;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`);
    for (const n of before) await run(db, n);
    await db.exec(`insert into settings (key, value, updated_by) values ('x', '1', 'test')`);
  });
  afterAll(() => db.close());

  it('vóór 0006 kan anon lezen en wissen; erna niets meer, en de eigenaar nog alles', async () => {
    await db.exec('set role anon');
    expect((await db.query('select * from settings')).rows).toHaveLength(1);
    await db.exec('set role winkel');

    await run(db, '0006_fase16_rls');

    const all = await tables();
    expect(all).toHaveLength(14);
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      for (const t of all) {
        await expect(db.query(`select * from "${t}"`), `${role} ${t}`).rejects.toThrow(/permission denied/);
        await expect(db.query(`delete from "${t}"`), `${role} ${t}`).rejects.toThrow(/permission denied/);
      }
    }
    for (const role of ['winkel', 'service_role']) {
      await db.exec(`set role ${role}`);
      expect((await db.query('select * from settings')).rows).toHaveLength(1);
    }
  });

  it('een tabel uit een volgende migratie is ook dicht; RLS alleen houdt anon ook tegen', async () => {
    await db.exec('set role winkel; create table later (id int); insert into later values (1); set role anon');
    await expect(db.query('select * from later')).rejects.toThrow(/permission denied/);
    // Second layer: even if somebody grants access again by mistake, there are no policies, so no rows.
    await db.exec('set role winkel; grant select on settings to anon; set role anon');
    expect((await db.query('select * from settings')).rows).toHaveLength(0);
    await db.exec('set role winkel; drop table later');
  });

  it('0007 (cadeaubonnen): de nieuwe tabellen zijn meteen dicht voor de publieke rollen', async () => {
    await db.exec('set role winkel');
    await run(db, '0007_fase18_cadeaubonnen');
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      for (const t of ['gift_cards', 'gift_card_moves']) await expect(db.query(`select * from ${t}`), `${role} ${t}`).rejects.toThrow(/permission denied/);
    }
    await db.exec('set role winkel');
    expect((await db.query('select * from gift_cards')).rows).toHaveLength(0);
  });

  it('twee keer uitvoeren kan geen kwaad', async () => {
    await db.exec('set role winkel');
    await run(db, '0006_fase16_rls');
  });
});

describe('de winkel met een rol zonder superuser', () => {
  it('elke tabel heeft RLS, geen enkele heeft policies of FORCE', async () => {
    const r = await (await getDb()).execute(sql`
      select relname, relrowsecurity as rls, relforcerowsecurity as force, (select count(*)::int from pg_policy where polrelid = c.oid) as policies
      from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'`);
    expect(r.rows).toHaveLength(16);
    for (const t of r.rows) expect(t).toMatchObject({ rls: true, force: false, policies: 0 });
  });

  it('bestellen met code, betalen en het beheer werken', async () => {
    const db = await getDb();
    await db.execute(sql.raw(`
      do $$ declare t text; begin
        create role winkel; grant usage on schema public to winkel;
        for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table %I owner to winkel', t); end loop;
      end $$`));
    await db.execute(sql`set role winkel`);
    const [me] = (await db.execute(sql`select rolsuper or rolbypassrls as bypass from pg_roles where rolname = current_user`)).rows;
    expect(me).toEqual({ bypass: false });

    const code = await createCode('Testernaam', '2099-12-31', 'beheer:test', EURO_1);
    const config = demoPosterConfig('half');
    const order = await createOrder(
      checkoutSchema.parse({
        design: { config: { ...config, route: { ...config.route, demo: false } }, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
        email: 'tester@voorbeeld.test',
        billing: { firstName: 'Test', lastName: 'Persoon', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
        isGift: false,
        discountCode: code.code,
        acceptTerms: true,
      }),
    );
    await startPayment(order.id);
    const [p] = await db.select().from(payments).where(eq(payments.orderId, order.id));
    await setMockPaymentStatus(p!.molliePaymentId, 'paid');
    expect((await processMolliePayment(p!.molliePaymentId)).outcome).toBe('verwerkt');
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0]!.status).toBe('betaald');
    expect(await listOrders({ q: order.number })).toHaveLength(1);
    expect(await orderDetail(order.id)).toBeTruthy();
    expect((await listCodes())[0]).toMatchObject({ orderNumber: order.number });
    const other = await createCode('Testernaam', '2099-12-31', 'beheer:test', EURO_1);
    expect(await disableCode(other.id)).toBe(true);
  });
});

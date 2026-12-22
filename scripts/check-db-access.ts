/**
 * Read-only check of who can reach what in the REAL database (Supabase). Changes nothing: every query runs in a
 * READ ONLY transaction. Prints roles, flags and table names only, never a URL, password or customer data.
 * Usage: npx tsx scripts/check-db-access.ts --doel=preview  or  --doel=productie (same targets as db:migrate:remote,
 * see db/remote.ts). Production is only checked via DATABASE_MIGRATION_URL_PRODUCTIE, never via a fallback.
 * Docs: https://supabase.com/docs/guides/database/postgres/row-level-security ,
 * https://www.postgresql.org/docs/current/ddl-rowsecurity.html (owners and BYPASSRLS roles skip RLS, unless FORCE is set)
 */
import nextEnv from '@next/env';
import postgres from 'postgres';
import { parseTarget, pickMigrationUrl } from '@/db/remote';

async function check(name: string, url: string | undefined) {
  console.log(`\n=== ${name} ===`);
  if (!url?.trim()) return console.log('niet ingevuld in deze omgeving');
  const client = postgres(url, { prepare: false, max: 1, connect_timeout: 15, onnotice: () => {} });
  try {
    await client.begin('read only', async (sql) => {
      console.log('Rol:');
      console.table([...(await sql`select current_user::text as rol, session_user::text as sessie, rolsuper as superuser, rolbypassrls as bypassrls from pg_roles where rolname = current_user`)]);
      console.log('Rollen die kunnen inloggen:');
      console.table([
        ...(await sql`select r.rolname::text as rol, r.rolsuper as superuser, r.rolbypassrls as bypassrls,
          (select count(*)::int from pg_stat_activity a where a.usename = r.rolname) as verbindingen_nu
          from pg_roles r where r.rolcanlogin order by 1`),
      ]);
      console.log('Instellingen van de publieke API (leeg = standaard):');
      console.table([...(await sql`select unnest(rolconfig)::text as instelling from pg_roles where rolname = 'authenticator'`)]);
      console.log('Tabellen, views en sequences in public:');
      console.table([
        ...(await sql`
          select c.relname::text as naam, c.relkind::text as soort, pg_get_userbyid(c.relowner)::text as eigenaar,
            pg_has_role(current_user, c.relowner, 'USAGE') as rol_is_eigenaar, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls,
            (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies,
            (select string_agg(distinct a.privilege_type, ',') from aclexplode(c.relacl) a where a.grantee = to_regrole('anon')) as anon,
            (select string_agg(distinct a.privilege_type, ',') from aclexplode(c.relacl) a where a.grantee = to_regrole('authenticated')) as authenticated,
            (select string_agg(distinct a.privilege_type, ',') from aclexplode(c.relacl) a where a.grantee = 0) as iedereen
          from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v','m','S','f') order by 1`),
      ]);
      console.log('Functies in public:');
      console.table([...(await sql`select proname::text as functie, prosecdef as security_definer from pg_proc where pronamespace = 'public'::regnamespace`)]);
      console.log('Standaardrechten voor nieuwe objecten in public:');
      console.table([
        ...(await sql`select pg_get_userbyid(defaclrole)::text as gemaakt_door, defaclobjtype::text as soort, defaclacl::text as rechten from pg_default_acl where defaclnamespace = 'public'::regnamespace order by 1, 2`),
      ]);
      console.log('Migratietabel (schema drizzle) bereikbaar:');
      console.table([
        ...(await sql`select r.rolname::text as rol, has_schema_privilege(r.rolname, 'drizzle', 'USAGE') as schema_usage from pg_roles r where r.rolname in ('anon','authenticated')`),
      ]);
      console.log('Opslagbuckets:');
      console.table([...(await sql`select id::text, public from storage.buckets order by 1`)]);
      console.log('Policies op opgeslagen bestanden:');
      console.table([
        ...(await sql`select policyname::text as naam, cmd::text, roles::text as rollen, qual::text as voorwaarde from pg_policies where schemaname = 'storage' and tablename = 'objects'`),
      ]);
    });
  } catch (e) {
    console.log('Controle mislukt:', e instanceof Error ? `${e.name} ${(e as { code?: string }).code ?? ''}` : 'onbekende fout');
  } finally {
    await client.end({ timeout: 5 });
  }
}

async function main() {
  const parsed = parseTarget(process.argv.slice(2));
  if (!parsed.ok) {
    console.error(parsed.error.replace('npm run db:migrate:remote --', 'npx tsx scripts/check-db-access.ts'));
    process.exit(1);
  }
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
  console.log(`Doel: ${target.target.toUpperCase()}, database ${target.host}${target.ref ? ` (project ${target.ref})` : ''}`);
  // Locally, DATABASE_URL in .env.local is the preview database the app uses (transaction pooler); only checked for preview.
  if (target.target === 'preview') await check('DATABASE_URL (de app)', process.env.DATABASE_URL);
  await check(`${target.source} (migraties)`, target.url);
}

void main();

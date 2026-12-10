import { defineConfig } from 'drizzle-kit';

// Docs: https://orm.drizzle.team/docs/drizzle-config-file
// Only used to *generate* SQL migrations from db/schema.ts. Applying them happens via
// scripts/migrate-local.ts (PGlite) or scripts/migrate-remote.ts (Supabase, only with permission).
export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema.ts',
  out: './db/migrations',
});

/**
 * Recognisable, non-secret description of a Postgres connection URL: host and Supabase project ref. Never the password
 * or the user name. Used by the migration scripts and by Beheer → Systeem, so Martijn can see which database is used.
 *
 * Supabase URL forms (https://supabase.com/docs/guides/database/connecting-to-postgres, checked 21 December 2026):
 * - direct:  postgresql://postgres:[PASSWORD]@db.<ref>.supabase.co:5432/postgres  (ref in the host)
 * - pooler:  postgresql://postgres.<ref>:[PASSWORD]@aws-0-<region>.pooler.supabase.com:5432 or :6543/postgres (ref in the user)
 */
export interface DatabaseLabel {
  host: string;
  port: string;
  /** Supabase project ref, or null when the URL does not look like Supabase. */
  ref: string | null;
}

const REF = /^[a-z0-9]{20}$/;

export function describeDatabaseUrl(raw: string | undefined | null): DatabaseLabel | null {
  if (!raw?.trim()) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const fromHost = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(u.hostname)?.[1];
  const fromUser = /^[^.]+\.([a-z0-9]+)$/.exec(decodeURIComponent(u.username))?.[1];
  const ref = [fromHost, fromUser].find((r) => r && REF.test(r)) ?? null;
  return { host: u.hostname, port: u.port || '5432', ref };
}

/** Supabase project ref from NEXT_PUBLIC_SUPABASE_URL (https://<ref>.supabase.co). Not secret: the browser gets it too. */
export function supabaseProjectRef(raw: string | undefined | null): string | null {
  if (!raw?.trim()) return null;
  try {
    const ref = /^([a-z0-9]+)\.supabase\.co$/.exec(new URL(raw.trim()).hostname)?.[1];
    return ref && REF.test(ref) ? ref : null;
  } catch {
    return null;
  }
}

/** "aws-0-eu-west-1.pooler.supabase.com (project <ref>)". The ref is public (it is in NEXT_PUBLIC_SUPABASE_URL). */
export function databaseLabelText(l: DatabaseLabel | null): string {
  if (!l) return 'geen';
  return l.ref ? `${l.host} (project ${l.ref})` : l.host;
}

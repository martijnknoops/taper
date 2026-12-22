import { desc, eq } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { settings, settingsEvents, type SettingsEvent } from '@/db/schema';
import { SETTING_SCHEMAS, defaultSettings, orderStopMessage, type SettingKey, type SiteSettings } from './schema';

/**
 * Reading and writing the admin settings (phase 9). This module is framework-free so it can be unit tested;
 * page caching lives in ./cached.ts.
 */

/** Always reads the database (no cache). Invalid or missing rows fall back to the safe defaults. */
export async function readSettings(): Promise<SiteSettings> {
  const db = await getDb();
  const rows = await db.select().from(settings);
  const out = defaultSettings();
  for (const r of rows) {
    if (r.key === 'bestelstop') {
      const p = SETTING_SCHEMAS.bestelstop.safeParse(r.value);
      if (p.success) out.bestelstop = p.data;
    } else if (r.key === 'melding') {
      const p = SETTING_SCHEMAS.melding.safeParse(r.value);
      if (p.success) out.melding = p.data;
    } else if (r.key === 'cadeaubon') {
      const p = SETTING_SCHEMAS.cadeaubon.safeParse(r.value);
      if (p.success) out.cadeaubon = p.data;
    }
  }
  return out;
}

export type SaveResult = { ok: true; changed: boolean } | { ok: false; errors: Record<string, string> };

/**
 * Validates and stores one setting, and logs the change (who, which, old, new) in settings_events.
 * The caller MUST have checked admin access (assertAdmin) first; `actor` is "beheer:<email>".
 */
export async function saveSetting<K extends SettingKey>(key: K, input: unknown, actor: string): Promise<SaveResult> {
  assertWinkel();
  const parsed = SETTING_SCHEMAS[key].safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[i.path.join('.') || 'algemeen'] ??= i.message;
    return { ok: false, errors };
  }
  const value = parsed.data;
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(settings).where(eq(settings.key, key)).for('update');
    const old = current?.value ?? null;
    if (old !== null && sameValue(old, value)) return { ok: true, changed: false };
    await tx
      .insert(settings)
      .values({ key, value, updatedBy: actor })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: actor, updatedAt: new Date() } });
    await tx.insert(settingsEvents).values({ actor, setting: key, oldValue: old, newValue: value });
    return { ok: true, changed: true };
  });
}

export async function recentSettingsEvents(limit = 50): Promise<SettingsEvent[]> {
  const db = await getDb();
  return db.select().from(settingsEvents).orderBy(desc(settingsEvents.createdAt)).limit(limit);
}

export class OrderStopError extends Error {}

/**
 * Throws while the order stop is on. Called inside createOrder() and startPayment(), so it also holds
 * for direct calls of server actions. Never called by webhooks: running payments keep working.
 */
export async function assertOrdersOpen(): Promise<void> {
  const { bestelstop } = await readSettings();
  if (bestelstop.enabled) throw new OrderStopError(orderStopMessage(bestelstop));
}

/** jsonb does not keep key order, so compare with sorted keys. Settings are flat objects. */
function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => (v && typeof v === 'object' ? JSON.stringify(Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)))) : JSON.stringify(v));
  return norm(a) === norm(b);
}

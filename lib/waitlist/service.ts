import { createElement } from 'react';
import { assertWinkel } from '@/lib/site-mode';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { waitlist } from '@/db/schema';
import { sendEmail, siteUrl } from '@/lib/email/send';
import { randomToken } from '@/lib/security/tokens';
import { WaitlistConfirm } from '@/emails/WaitlistConfirm';

/** Exactly the text the visitor agrees to; stored with every sign-up. */
export const CONSENT_TEXT =
  'Ik wil mails van Taper over de Zone 2-collectie en de eerste sokken-drop, hooguit één per maand. Afmelden kan altijd met de link in elke mail.';

export const WAITLIST_SOURCES = ['home', 'zone-2', 'footer', 'cadeau', 'vragen', 'over'] as const;

export const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Vul een geldig e-mailadres in.').max(254)),
  source: z.enum(WAITLIST_SOURCES).catch('home'),
});

const RESEND_AFTER_MS = 10 * 60 * 1000;

/**
 * Double opt-in. Always answers the same to the visitor (no leaking whether an address is already on the list).
 * Sends a confirmation mail unless one was sent in the last 10 minutes or the address is already confirmed.
 */
export async function subscribe(emailRaw: string, sourceRaw: string): Promise<{ ok: true } | { ok: false; error: string }> {
  assertWinkel();
  const parsed = subscribeSchema.safeParse({ email: emailRaw, source: sourceRaw });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Ongeldige invoer.' };
  const { email, source } = parsed.data;
  const db = await getDb();
  const [existing] = await db.select().from(waitlist).where(eq(waitlist.email, email));

  let row = existing;
  if (!existing) {
    [row] = await db
      .insert(waitlist)
      .values({ email, source, consentText: CONSENT_TEXT, confirmToken: randomToken(), unsubscribeToken: randomToken() })
      .onConflictDoNothing()
      .returning();
    if (!row) return { ok: true }; // concurrent sign-up
  } else if (existing.confirmedAt && !existing.unsubscribedAt) {
    return { ok: true }; // already on the list
  } else if (!existing.unsubscribedAt && Date.now() - existing.createdAt.getTime() < RESEND_AFTER_MS) {
    return { ok: true }; // confirmation mail sent recently
  } else {
    // Unsubscribed earlier or old unconfirmed sign-up: start a fresh opt-in with new tokens.
    [row] = await db
      .update(waitlist)
      .set({
        source,
        consentText: CONSENT_TEXT,
        confirmToken: randomToken(),
        unsubscribeToken: randomToken(),
        confirmedAt: null,
        unsubscribedAt: null,
        createdAt: new Date(),
      })
      .where(eq(waitlist.id, existing.id))
      .returning();
  }

  const base = siteUrl();
  await sendEmail({
    type: 'wachtlijst_bevestiging',
    to: email,
    subject: 'Bevestig je inschrijving bij Taper',
    idempotencyKey: `wachtlijst:${row!.id}:bevestiging:${row!.confirmToken}`,
    waitlistId: row!.id,
    element: createElement(WaitlistConfirm, {
      siteUrl: base,
      confirmUrl: `${base}/wachtlijst/bevestig?token=${encodeURIComponent(row!.confirmToken)}`,
      unsubscribeUrl: `${base}/wachtlijst/afmelden?token=${encodeURIComponent(row!.unsubscribeToken)}`,
    }),
  });
  return { ok: true };
}

export async function findByConfirmToken(token: string) {
  assertWinkel();
  if (!token || token.length > 100) return null;
  const db = await getDb();
  const [row] = await db.select().from(waitlist).where(eq(waitlist.confirmToken, token));
  return row ?? null;
}

export async function confirm(token: string): Promise<'bevestigd' | 'al_bevestigd' | 'ongeldig'> {
  assertWinkel();
  const row = await findByConfirmToken(token);
  if (!row || row.unsubscribedAt) return 'ongeldig';
  if (row.confirmedAt) return 'al_bevestigd';
  const db = await getDb();
  await db.update(waitlist).set({ confirmedAt: new Date() }).where(eq(waitlist.id, row.id));
  return 'bevestigd';
}

export async function unsubscribe(token: string): Promise<'afgemeld' | 'ongeldig'> {
  assertWinkel();
  if (!token || token.length > 100) return 'ongeldig';
  const db = await getDb();
  const [row] = await db.select().from(waitlist).where(eq(waitlist.unsubscribeToken, token));
  if (!row) return 'ongeldig';
  if (!row.unsubscribedAt) await db.update(waitlist).set({ unsubscribedAt: new Date() }).where(eq(waitlist.id, row.id));
  return 'afgemeld';
}

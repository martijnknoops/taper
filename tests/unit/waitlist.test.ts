import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { contactRequests, emailLog, waitlist } from '@/db/schema';
import { confirm, subscribe, unsubscribe } from '@/lib/waitlist/service';
import { submitContact } from '@/lib/contact/service';

describe('wachtlijst met dubbele opt-in', () => {
  it('inschrijven stuurt één bevestigingsmail met afmeldlink, pas bevestigd na klikken', async () => {
    const r = await subscribe('  Loper@Voorbeeld.TEST ', 'zone-2');
    expect(r.ok).toBe(true);
    const db = await getDb();
    const [row] = await db.select().from(waitlist).where(eq(waitlist.email, 'loper@voorbeeld.test'));
    expect(row!.confirmedAt).toBeNull();
    expect(row!.source).toBe('zone-2');
    expect(row!.consentText).toMatch(/Afmelden kan altijd/);
    const mails = await db.select().from(emailLog).where(eq(emailLog.waitlistId, row!.id));
    expect(mails).toHaveLength(1);
    expect(mails[0]!.previewHtml).toContain(`/wachtlijst/bevestig?token=${row!.confirmToken}`);
    expect(mails[0]!.previewHtml).toContain(`/wachtlijst/afmelden?token=${row!.unsubscribeToken}`);

    // Opnieuw inschrijven binnen 10 minuten: geen tweede mail.
    await subscribe('loper@voorbeeld.test', 'home');
    expect(await db.select().from(emailLog).where(eq(emailLog.waitlistId, row!.id))).toHaveLength(1);

    expect(await confirm(row!.confirmToken)).toBe('bevestigd');
    expect(await confirm(row!.confirmToken)).toBe('al_bevestigd');
    expect(await confirm('verkeerd')).toBe('ongeldig');
    expect(await unsubscribe(row!.unsubscribeToken)).toBe('afgemeld');
    const [after] = await db.select().from(waitlist).where(eq(waitlist.id, row!.id));
    expect(after!.unsubscribedAt).not.toBeNull();
  });

  it('weigert een ongeldig e-mailadres', async () => {
    const r = await subscribe('geen-adres', 'home');
    expect(r.ok).toBe(false);
  });
});

describe('contactformulier', () => {
  it('bewaart de aanvraag en mailt alleen intern', async () => {
    const r = await submitContact({ name: 'Test Organisator', organisation: 'Testloop', email: 'org@voorbeeld.test', message: 'Hallo' });
    expect(r.ok).toBe(true);
    const db = await getDb();
    const [row] = await db.select().from(contactRequests).where(eq(contactRequests.email, 'org@voorbeeld.test'));
    const mails = await db.select().from(emailLog).where(eq(emailLog.contactRequestId, row!.id));
    expect(mails.map((m) => m.recipient)).toEqual(['intern@taper.test']);
  });

  it('geeft veldfouten terug', async () => {
    const r = await submitContact({ name: '', organisation: '', email: 'x', message: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['email', 'name', 'organisation']);
  });
});

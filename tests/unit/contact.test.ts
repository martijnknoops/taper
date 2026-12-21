import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { contactRequests, emailLog } from '@/db/schema';
import { CONTACT_SUBJECTS, CONTACT_SUBJECT_KEYS } from '@/lib/contact/subjects';
import { submitContact } from '@/lib/contact/service';
import { resetEnvCache } from '@/lib/env';
import { mockEmailProvider } from '@/lib/integrations/email/mock';

/** Phase 18: the contact form is for everybody. */
const input = (over: Record<string, unknown> = {}) =>
  ({
    firstName: 'Test',
    lastName: 'Afzender',
    email: 'afzender@voorbeeld.test',
    subject: 'anders',
    orderNumber: '',
    organisation: '',
    message: 'Mijn vraag',
    ...over,
  }) as Record<string, string>;

afterEach(() => {
  delete process.env.ADMIN_NOTIFY_EMAIL;
  delete process.env.CONTACT_EMAIL;
  resetEnvCache();
  vi.restoreAllMocks();
});

describe('contactformulier', () => {
  it.each(CONTACT_SUBJECT_KEYS)(
    'onderwerp "%s": mail naar Taper met Reply-To, en een kopie naar de afzender',
    async (subject) => {
      process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
      resetEnvCache();
      const send = vi.spyOn(mockEmailProvider, 'send');
      expect(
        await submitContact(
          input({
            subject,
            email: `${subject}@voorbeeld.test`,
            orderNumber: 'TP-2026-00001',
            organisation: 'Voorbeeldloop',
          }),
        ),
      ).toEqual({ ok: true });
      const [row] = await (
        await getDb()
      )
        .select()
        .from(contactRequests)
        .where(eq(contactRequests.email, `${subject}@voorbeeld.test`));
      // The race or club only counts with "samenwerking".
      expect(row).toMatchObject({
        subject,
        orderNumber: 'TP-2026-00001',
        organisation: subject === 'samenwerking' ? 'Voorbeeldloop' : '',
      });
      const [intern, copy] = send.mock.calls.map(([m]) => m);
      expect(intern).toMatchObject({
        to: 'intern@taper.test',
        replyTo: `${subject}@voorbeeld.test`,
        subject: `${CONTACT_SUBJECTS[subject]}: Test Afzender`,
      });
      expect(copy).toMatchObject({ to: `${subject}@voorbeeld.test` });
      expect(copy!.replyTo).not.toBe(`${subject}@voorbeeld.test`);
      expect(copy!.text).toContain('Mijn vraag');
      expect(copy!.text).toContain('zo snel mogelijk');
      expect(copy!.text).not.toMatch(/\d+ (uur|dagen|werkdagen)/);
    },
  );

  it('weigert zonder naam, adres, onderwerp of bericht', async () => {
    const r = await submitContact({ firstName: ' ', lastName: '', email: 'x', subject: 'iets', message: ' ' });
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(['email', 'firstName', 'lastName', 'message', 'subject']);
  });

  it('een regeleinde in de naam komt nooit in het onderwerp van de mail', async () => {
    process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
    resetEnvCache();
    const send = vi.spyOn(mockEmailProvider, 'send');
    await submitContact(input({ lastName: 'Test\r\nBcc: iemand@voorbeeld.test' }));
    expect(send.mock.calls[0]![0].subject).not.toMatch(/[\r\n]/);
  });

  // Decided 21 December 2026: the contact form goes to CONTACT_EMAIL (info@), order notifications stay on ADMIN_NOTIFY_EMAIL.
  it('met CONTACT_EMAIL gaat de interne mail daarheen, met de afzender als Reply-To', async () => {
    process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
    process.env.CONTACT_EMAIL = 'contact@taper.test';
    resetEnvCache();
    const send = vi.spyOn(mockEmailProvider, 'send');
    await submitContact(input({ email: 'contactadres@voorbeeld.test' }));
    const [intern, copy] = send.mock.calls.map(([m]) => m);
    expect(intern).toMatchObject({ to: 'contact@taper.test', replyTo: 'contactadres@voorbeeld.test' });
    expect(copy).toMatchObject({ to: 'contactadres@voorbeeld.test' });
    expect(send.mock.calls.map(([m]) => m.to)).not.toContain('intern@taper.test');
  });

  it('zonder CONTACT_EMAIL valt de interne mail terug op ADMIN_NOTIFY_EMAIL', async () => {
    process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
    resetEnvCache();
    const send = vi.spyOn(mockEmailProvider, 'send');
    await submitContact(input({ email: 'terugval@voorbeeld.test' }));
    expect(send.mock.calls[0]![0]).toMatchObject({ to: 'intern@taper.test', replyTo: 'terugval@voorbeeld.test' });
  });

  it('zonder CONTACT_EMAIL en ADMIN_NOTIFY_EMAIL blijft het bericht bewaard, met een waarschuwing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await submitContact(input({ email: 'bewaard@voorbeeld.test' }));
    const db = await getDb();
    const [row] = await db.select().from(contactRequests).where(eq(contactRequests.email, 'bewaard@voorbeeld.test'));
    const mails = await db.select().from(emailLog).where(eq(emailLog.contactRequestId, row!.id));
    expect(mails.map((m) => m.type)).toEqual(['contact_bevestiging']);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/CONTACT_EMAIL.*ADMIN_NOTIFY_EMAIL/));
  });

  it('voornaam en familienaam apart (fase 19): bewaard, in de mail naar Taper en in de groet', async () => {
    process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
    resetEnvCache();
    const send = vi.spyOn(mockEmailProvider, 'send');
    await submitContact(input({ firstName: ' Jan ', lastName: 'Van den Voorbeeld', email: 'namen@voorbeeld.test' }));
    const db = await getDb();
    const [row] = await db.select().from(contactRequests).where(eq(contactRequests.email, 'namen@voorbeeld.test'));
    expect(row).toMatchObject({ firstName: 'Jan', lastName: 'Van den Voorbeeld', name: 'Jan Van den Voorbeeld' });
    const [internal, copy] = send.mock.calls.map((c) => c[0]);
    expect(internal!.subject).toBe(`${CONTACT_SUBJECTS.anders}: Jan Van den Voorbeeld`);
    expect(internal!.text).toContain('Voornaam: Jan');
    expect(internal!.text).toContain('Familienaam: Van den Voorbeeld');
    expect(copy!.text).toContain('Bedankt voor je bericht, Jan');
    expect(copy!.text).not.toContain('Familienaam');
  });
});

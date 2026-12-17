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
    name: 'Test Afzender',
    email: 'afzender@voorbeeld.test',
    subject: 'anders',
    orderNumber: '',
    organisation: '',
    message: 'Mijn vraag',
    ...over,
  }) as Record<string, string>;

afterEach(() => {
  delete process.env.ADMIN_NOTIFY_EMAIL;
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
    const r = await submitContact({ name: ' ', email: 'x', subject: 'iets', message: ' ' });
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(['email', 'message', 'name', 'subject']);
  });

  it('een regeleinde in de naam komt nooit in het onderwerp van de mail', async () => {
    process.env.ADMIN_NOTIFY_EMAIL = 'intern@taper.test';
    resetEnvCache();
    const send = vi.spyOn(mockEmailProvider, 'send');
    await submitContact(input({ name: 'Test\r\nBcc: iemand@voorbeeld.test' }));
    expect(send.mock.calls[0]![0].subject).not.toMatch(/[\r\n]/);
  });

  it('zonder ADMIN_NOTIFY_EMAIL blijft het bericht bewaard', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await submitContact(input({ email: 'bewaard@voorbeeld.test' }));
    const db = await getDb();
    const [row] = await db.select().from(contactRequests).where(eq(contactRequests.email, 'bewaard@voorbeeld.test'));
    const mails = await db.select().from(emailLog).where(eq(emailLog.contactRequestId, row!.id));
    expect(mails.map((m) => m.type)).toEqual(['contact_bevestiging']);
  });
});

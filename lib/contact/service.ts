import { createElement } from 'react';
import { assertWinkel } from '@/lib/site-mode';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { contactRequests } from '@/db/schema';
import { env } from '@/lib/env';
import { fullName } from '@/lib/orders/address';
import { sendEmail, siteUrl } from '@/lib/email/send';
import { ContactConfirmation, ContactInternal } from '@/emails/ContactMails';
import { CONTACT_SUBJECTS, CONTACT_SUBJECT_KEYS } from './subjects';

/** These end up in the subject of a mail: always one line. */
const oneLine = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, ' ').trim())
    .pipe(z.string().max(max, `Maximaal ${max} tekens.`));

export const contactSchema = z.object({
  firstName: oneLine(50).refine(Boolean, 'Vul je voornaam in.'),
  lastName: oneLine(50).refine(Boolean, 'Vul je familienaam in.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Vul een geldig e-mailadres in.').max(254)),
  subject: z.enum(CONTACT_SUBJECT_KEYS, { message: 'Kies een onderwerp.' }),
  orderNumber: oneLine(30).default(''),
  organisation: oneLine(150).default(''),
  message: z.string().trim().min(1, 'Vul je bericht in.').max(3000, 'Je bericht is te lang (max. 3000 tekens).'),
});

export type ContactInput = z.input<typeof contactSchema>;

/**
 * Stores the request, mails it to Taper (CONTACT_EMAIL, falling back to ADMIN_NOTIFY_EMAIL, with the sender as Reply-To) and sends the sender a copy
 * (phase 18). A mail that fails does not matter for the visitor: the request is in /beheer.
 */
export async function submitContact(
  input: ContactInput | Record<string, string>,
): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  assertWinkel();
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { ok: false, errors };
  }
  // The race or club only counts with "samenwerking": the field is hidden for the other subjects.
  const data = {
    ...parsed.data,
    name: fullName(parsed.data),
    organisation: parsed.data.subject === 'samenwerking' ? parsed.data.organisation : '',
  };
  const db = await getDb();
  const [row] = await db
    .insert(contactRequests)
    .values({ ...data, orderNumber: data.orderNumber || null })
    .returning();
  const base = siteUrl();
  const mail = { siteUrl: base, ...data, subject: CONTACT_SUBJECTS[data.subject] };
  const to = env().CONTACT_EMAIL ?? env().ADMIN_NOTIFY_EMAIL;
  if (to) {
    await sendEmail({
      type: 'contact_intern',
      to,
      replyTo: data.email,
      subject: `${mail.subject}: ${data.name}`,
      idempotencyKey: `contact:${row!.id}:intern`,
      contactRequestId: row!.id,
      element: createElement(ContactInternal, { ...mail, adminUrl: `${base}/beheer/contact` }),
    });
  } else {
    console.warn(
      '[contact] CONTACT_EMAIL en ADMIN_NOTIFY_EMAIL ontbreken: geen interne mail verstuurd (aanvraag staat wel in het beheer).',
    );
  }
  await sendEmail({
    type: 'contact_bevestiging',
    to: data.email,
    subject: 'We hebben je bericht ontvangen',
    idempotencyKey: `contact:${row!.id}:bevestiging`,
    contactRequestId: row!.id,
    element: createElement(ContactConfirmation, mail),
  });
  return { ok: true };
}

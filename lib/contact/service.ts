import { createElement } from 'react';
import { assertWinkel } from '@/lib/site-mode';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { contactRequests } from '@/db/schema';
import { env } from '@/lib/env';
import { sendEmail, siteUrl } from '@/lib/email/send';
import { ContactInternal } from '@/emails/ContactInternal';

export const contactSchema = z.object({
  name: z.string().trim().min(1, 'Vul je naam in.').max(100),
  organisation: z.string().trim().min(1, 'Vul de wedstrijd of club in.').max(150),
  email: z.string().trim().toLowerCase().pipe(z.email('Vul een geldig e-mailadres in.').max(254)),
  message: z.string().trim().max(3000, 'Je bericht is te lang (max. 3000 tekens).').default(''),
});

export type ContactInput = z.input<typeof contactSchema>;

/** Stores the request and notifies Taper internally. Never sends an automatic reply to the sender. */
export async function submitContact(input: ContactInput): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  assertWinkel();
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { ok: false, errors };
  }
  const db = await getDb();
  const [row] = await db.insert(contactRequests).values(parsed.data).returning();
  const to = env().ADMIN_NOTIFY_EMAIL;
  if (to) {
    const base = siteUrl();
    await sendEmail({
      type: 'contact_intern',
      to,
      subject: `Contactaanvraag: ${parsed.data.organisation}`,
      idempotencyKey: `contact:${row!.id}:intern`,
      contactRequestId: row!.id,
      element: createElement(ContactInternal, { siteUrl: base, ...parsed.data, adminUrl: `${base}/beheer/contact` }),
    });
  } else {
    console.warn('[contact] ADMIN_NOTIFY_EMAIL ontbreekt: geen interne mail verstuurd (aanvraag staat wel in het beheer).');
  }
  return { ok: true };
}

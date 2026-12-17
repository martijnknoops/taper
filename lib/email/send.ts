import type { ReactElement } from 'react';
import { assertWinkel } from '@/lib/site-mode';
import { render, toPlainText } from '@react-email/render';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { emailLog } from '@/db/schema';
import { env } from '@/lib/env';
import { emailProvider, type EmailAttachment } from '@/lib/integrations/email';
import { logEvent } from '@/lib/orders/service';

export const EMAIL_TYPES = [
  'contact_intern',
  'contact_bevestiging',
  'bestelbevestiging',
  'betaling_mislukt',
  'betaling_verlopen',
  'betaling_geannuleerd',
  'verzonden',
  'cadeaubon',
  'cadeaubon_gepland',
  'intern_nieuwe_bestelling',
  'intern_drukker_fout',
] as const;
export type EmailType = (typeof EMAIL_TYPES)[number];

export interface SendInput {
  type: EmailType;
  to: string;
  subject: string;
  element: ReactElement;
  /** One mail per key. Repeating a call with the same key never sends a second mail. */
  idempotencyKey: string;
  orderId?: string;
  contactRequestId?: string;
  giftCardId?: string;
  /** Default: EMAIL_REPLY_TO. */
  replyTo?: string;
  attachments?: EmailAttachment[];
  /** Who triggered it, for the order timeline. */
  actor?: string;
}

export type SendResult = { status: 'verzonden' | 'mock' | 'fout' | 'overgeslagen'; logId: string | null; error?: string };

/**
 * Renders (HTML + plain text), logs in email_log and sends.
 * Idempotent: the unique idempotency_key is claimed BEFORE sending, so two concurrent calls send at most one mail.
 * Docs: https://react.email/docs/utilities/render
 */
export async function sendEmail(input: SendInput): Promise<SendResult> {
  assertWinkel();
  const db = await getDb();
  const html = await render(input.element);
  const text = toPlainText(html);
  const provider = emailProvider();

  const [claimed] = await db
    .insert(emailLog)
    .values({
      orderId: input.orderId ?? null,
      contactRequestId: input.contactRequestId ?? null,
      giftCardId: input.giftCardId ?? null,
      type: input.type,
      recipient: input.to,
      subject: input.subject,
      status: 'wachtrij',
      idempotencyKey: input.idempotencyKey,
      previewHtml: provider.mode === 'mock' ? html : null,
      previewText: provider.mode === 'mock' ? text : null,
    })
    .onConflictDoNothing({ target: emailLog.idempotencyKey })
    .returning();
  if (!claimed) return { status: 'overgeslagen', logId: null };

  try {
    const { id } = await provider.send({
      to: input.to,
      subject: input.subject,
      html,
      text,
      type: input.type,
      idempotencyKey: input.idempotencyKey,
      replyTo: input.replyTo ?? env().EMAIL_REPLY_TO,
      attachments: input.attachments,
    });
    const status = provider.mode === 'mock' ? 'mock' : 'verzonden';
    await db.update(emailLog).set({ status, providerId: id }).where(eq(emailLog.id, claimed.id));
    if (input.orderId)
      await logEvent(db, { orderId: input.orderId, type: 'mail', actor: input.actor ?? 'systeem', data: { type: input.type, to: input.to, status } });
    return { status, logId: claimed.id };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.update(emailLog).set({ status: 'fout', error }).where(eq(emailLog.id, claimed.id));
    if (input.orderId)
      await logEvent(db, { orderId: input.orderId, type: 'mail', actor: input.actor ?? 'systeem', reason: error, data: { type: input.type, status: 'fout' } });
    console.error(`[mail] ${input.type} mislukt: ${error}`);
    return { status: 'fout', logId: claimed.id, error };
  }
}

export function siteUrl(): string {
  return env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
}

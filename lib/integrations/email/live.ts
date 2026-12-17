import { Resend } from 'resend';
import type { EmailProvider, OutgoingEmail } from './types';

/**
 * Resend. Docs: https://resend.com/docs/api-reference/emails/send-email
 * Idempotency: https://resend.com/docs/dashboard/emails/idempotency-keys
 * Attachments: https://resend.com/docs/dashboard/emails/attachments (a mail is at most 40 MB, attachments included)
 */
export function createResendEmail(apiKey: string, from: string, defaultReplyTo: string): EmailProvider {
  const resend = new Resend(apiKey);
  return {
    mode: 'live',
    async send(mail: OutgoingEmail) {
      const { data, error } = await resend.emails.send(
        {
          from,
          to: mail.to,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          replyTo: mail.replyTo ?? defaultReplyTo,
          ...(mail.attachments ? { attachments: mail.attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.contentType })) } : {}),
        },
        { idempotencyKey: mail.idempotencyKey },
      );
      if (error || !data) throw new Error(`Resend: ${error?.name ?? 'onbekende fout'}: ${error?.message ?? ''}`);
      return { id: data.id };
    },
  };
}

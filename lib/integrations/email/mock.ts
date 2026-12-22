import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { env } from '@/lib/env';
import type { EmailProvider, OutgoingEmail } from './types';

export function outboxDir(): string {
  return path.join(env().dataDir, 'outbox');
}

/**
 * Local copies in .data/outbox/ (used by the end-to-end tests). Never on Vercel: there is no writable disk (phase 12).
 */
export function outboxFilesEnabled(): boolean {
  return !env().platform.vercel;
}

/**
 * Mails never leave the machine. The rendered mail (HTML + text) is always stored in the database (email_log, see
 * lib/email/send.ts) and shown in /beheer → Uitgaande mails; that works on Vercel too. Locally a copy also goes to
 * .data/outbox/.
 */
export const mockEmailProvider: EmailProvider = {
  mode: 'mock',
  async send(mail: OutgoingEmail) {
    const id = `mock_${Date.now()}_${randomBytes(4).toString('hex')}`;
    if (!outboxFilesEnabled()) return { id };
    const dir = outboxDir();
    await fs.mkdir(dir, { recursive: true });
    const base = `${new Date().toISOString().replace(/[:.]/g, '-')}_${mail.type}_${id}`;
    const attachments = mail.attachments ?? [];
    for (const [i, a] of attachments.entries()) await fs.writeFile(path.join(dir, `${base}_bijlage${i + 1}_${path.basename(a.filename)}`), a.content);
    await fs.writeFile(
      path.join(dir, `${base}.json`),
      JSON.stringify({ id, from: env().EMAIL_FROM, replyTo: mail.replyTo ?? env().EMAIL_REPLY_TO, ...mail, attachments: attachments.map((a) => a.filename) }, null, 2),
    );
    await fs.writeFile(path.join(dir, `${base}.html`), mail.html);
    return { id };
  },
};

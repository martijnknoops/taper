import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { env } from '@/lib/env';
import type { EmailProvider, OutgoingEmail } from './types';

export function outboxDir(): string {
  return path.join(env().dataDir, 'outbox');
}

/** Mails never leave the machine: they are written to .data/outbox/ (and logged in email_log). */
export const mockEmailProvider: EmailProvider = {
  mode: 'mock',
  async send(mail: OutgoingEmail) {
    const id = `mock_${Date.now()}_${randomBytes(4).toString('hex')}`;
    const dir = outboxDir();
    await fs.mkdir(dir, { recursive: true });
    const base = `${new Date().toISOString().replace(/[:.]/g, '-')}_${mail.type}_${id}`;
    await fs.writeFile(
      path.join(dir, `${base}.json`),
      JSON.stringify({ id, from: env().EMAIL_FROM, replyTo: mail.replyTo ?? env().EMAIL_REPLY_TO, ...mail }, null, 2),
    );
    await fs.writeFile(path.join(dir, `${base}.html`), mail.html);
    return { id };
  },
};

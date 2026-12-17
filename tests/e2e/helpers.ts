import fs from 'node:fs';
import path from 'node:path';

const OUTBOX = path.join(process.cwd(), '.data', 'e2e', 'outbox');
/** Outbox of the second server (tracking on, port 3101). */
export const TRACKING_OUTBOX = path.join(process.cwd(), '.data', 'e2e-tracking', 'outbox');

export interface OutboxMail {
  to: string;
  subject: string;
  html: string;
  text: string;
  type: string;
  replyTo?: string;
}

/** Mails the app "sent" in mock mode (oldest first). */
export function outbox(dir = OUTBOX): OutboxMail[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as OutboxMail);
}

export async function waitForMail(pred: (m: OutboxMail) => boolean, timeoutMs = 10_000, dir = OUTBOX): Promise<OutboxMail> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const m = outbox(dir).filter(pred).pop();
    if (m) return m;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Mail niet gevonden in de outbox');
}

export function linkFrom(html: string, pathPart: string): string {
  const escaped = pathPart.replace(/[/?]/g, '\\$&');
  const m = html.match(new RegExp(`href="(https?://[^"]*${escaped}[^"]*)"`));
  if (!m) throw new Error(`Link ${pathPart} niet gevonden`);
  return m[1]!.replace(/&amp;/g, '&');
}

export const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@voorbeeld.test`;

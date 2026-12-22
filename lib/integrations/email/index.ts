import { env } from '@/lib/env';
import type { EmailProvider } from './types';
import { createResendEmail } from './live';
import { mockEmailProvider } from './mock';

export type { EmailAttachment, EmailProvider, OutgoingEmail } from './types';

export function emailProvider(): EmailProvider {
  const e = env();
  if (e.modes.email === 'live' && e.RESEND_API_KEY) return createResendEmail(e.RESEND_API_KEY, e.EMAIL_FROM, e.EMAIL_REPLY_TO);
  return mockEmailProvider;
}

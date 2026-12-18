'use server';

import { assertWinkel } from '@/lib/site-mode';
import { submitContact } from '@/lib/contact/service';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';

/** `lead`: a race or club wants to work together (only that counts as a lead in the statistics). */
export type FormState = { status: 'idle' | 'ok' | 'error'; lead?: boolean; message?: string; errors?: Record<string, string> };

export async function contactAction(_prev: FormState, form: FormData): Promise<FormState> {
  assertWinkel();
  if (String(form.get('website') ?? '')) return { status: 'ok' };
  const rl = await rateLimit('contact', await clientIp(), 5, 3600);
  if (!rl.ok) return { status: 'error', message: 'Even geduld: probeer het over een uur opnieuw.' };
  const text = (key: string) => String(form.get(key) ?? '');
  const subject = text('subject');
  const res = await submitContact({ firstName: text('firstName'), lastName: text('lastName'), email: text('email'), subject, orderNumber: text('orderNumber'), organisation: text('organisation'), message: text('message') });
  if (!res.ok) return { status: 'error', message: 'Kijk de gemarkeerde velden even na.', errors: res.errors };
  return { status: 'ok', lead: subject === 'samenwerking', message: 'Je bericht is goed aangekomen. Je krijgt een kopie per mail, en Taper antwoordt zo snel mogelijk.' };
}

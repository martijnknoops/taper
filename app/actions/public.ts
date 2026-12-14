'use server';

import { assertWinkel } from '@/lib/site-mode';
import { submitContact } from '@/lib/contact/service';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';

export type FormState = { status: 'idle' | 'ok' | 'error'; message?: string; errors?: Record<string, string> };

export async function contactAction(_prev: FormState, form: FormData): Promise<FormState> {
  assertWinkel();
  if (String(form.get('website') ?? '')) return { status: 'ok' };
  const rl = await rateLimit('contact', await clientIp(), 5, 3600);
  if (!rl.ok) return { status: 'error', message: 'Even geduld: probeer het over een uur opnieuw.' };
  const res = await submitContact({
    name: String(form.get('name') ?? ''),
    organisation: String(form.get('organisation') ?? ''),
    email: String(form.get('email') ?? ''),
    message: String(form.get('message') ?? ''),
  });
  if (!res.ok) return { status: 'error', message: 'Kijk de gemarkeerde velden even na.', errors: res.errors };
  return { status: 'ok', message: 'Bedankt. Je bericht is goed aangekomen; Taper neemt zelf contact met je op.' };
}

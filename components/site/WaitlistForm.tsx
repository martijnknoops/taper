'use client';

import { useActionState, useId } from 'react';
import { subscribeAction, type FormState } from '@/app/actions/public';

const CONSENT =
  'Hooguit één mail per maand over de Zone 2-collectie en de eerste sokken-drop. Je bevestigt je inschrijving via een mail en afmelden kan altijd.';

export function WaitlistForm({
  source,
  title = 'Blijf op de hoogte',
  text = 'Nieuws over de Zone 2-collectie en de eerste sokken-drop. Hooguit één mail per maand.',
  compact = false,
  dark = false,
}: {
  source: string;
  title?: string;
  text?: string;
  compact?: boolean;
  dark?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribeAction, { status: 'idle' });
  const id = useId();
  return (
    <div data-testid={`wachtlijst-${source}`}>
      {!compact && <h3 className="mb-2 text-[26px]">{title}</h3>}
      {!compact && <p className="muted">{text}</p>}
      {compact && <p className={`mb-2 text-sm ${dark ? 'text-[#c3c9d4]' : 'muted'}`}>{text}</p>}
      {state.status === 'ok' ? (
        <p role="status" className={`mt-3 text-[15px] font-semibold ${dark ? 'text-white' : ''}`}>
          {state.message}
        </p>
      ) : (
        <form action={action} className="mt-4 flex flex-wrap gap-2.5" noValidate>
          <input type="hidden" name="source" value={source} />
          <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}>
            <label>
              Website <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <label htmlFor={`${id}-email`} className="sr-only">
            E-mailadres
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="jouw@email.be"
            aria-describedby={`${id}-consent`}
            aria-invalid={state.status === 'error' || undefined}
            className={`min-h-[50px] flex-[1_1_220px] rounded-full border-[1.5px] px-4 ${dark ? 'border-white/30 bg-white/10 text-white placeholder:text-white/60' : 'border-rule bg-papier'}`}
          />
          <button className="btn" type="submit" disabled={pending}>
            {pending ? 'Even geduld…' : 'Inschrijven'}
          </button>
          <p id={`${id}-consent`} className={`w-full text-[13px] ${dark ? 'text-[#c3c9d4]' : 'muted'}`}>
            {CONSENT}
          </p>
          {state.status === 'error' && (
            <p role="alert" className={`w-full text-sm ${dark ? 'text-[#ffb4b4]' : 'err'}`}>
              {state.message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

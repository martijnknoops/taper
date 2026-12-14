'use client';

import { useActionState } from 'react';
import { contactAction, type FormState } from '@/app/actions/public';
import { PushEvent } from '@/components/tracking/PushEvent';
import { generateLeadEvent } from '@/lib/tracking/datalayer';

export function ContactForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(contactAction, { status: 'idle' });
  if (state.status === 'ok')
    return (
      <div className="blk" role="status">
        <h3 className="mb-2">Bedankt</h3>
        <p className="m-0">{state.message}</p>
        {state.message && <PushEvent event={generateLeadEvent()} />}
      </div>
    );
  const err = (k: string) => state.errors?.[k];
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="fld">
      <label htmlFor={`c-${name}`}>{label}</label>
      <input id={`c-${name}`} name={name} aria-invalid={!!err(name) || undefined} aria-describedby={err(name) ? `c-${name}-err` : undefined} {...props} />
      {err(name) && (
        <small id={`c-${name}-err`} className="err">
          {err(name)}
        </small>
      )}
    </div>
  );
  return (
    <form action={action} className="blk grid max-w-[560px] gap-1" noValidate>
      <div aria-hidden="true" data-layout-ignore style={{ position: 'absolute', left: '-9999px' }}>
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {field('name', 'Je naam', { required: true, autoComplete: 'name', maxLength: 100 })}
      {field('organisation', 'Wedstrijd of club', { required: true, maxLength: 150 })}
      {field('email', 'E-mailadres', { required: true, type: 'email', autoComplete: 'email' })}
      <div className="fld">
        <label htmlFor="c-message">Bericht</label>
        <textarea id="c-message" name="message" maxLength={3000} />
      </div>
      {state.status === 'error' && (
        <p role="alert" className="err">
          {state.message}
        </p>
      )}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Even geduld…' : 'Neem contact op'}
      </button>
      <p className="muted mt-3 text-sm">
        Je bericht komt bij Taper terecht en wordt persoonlijk beantwoord. We gebruiken je gegevens alleen om je te antwoorden.
      </p>
    </form>
  );
}

'use client';

import { useActionState, useState } from 'react';
import { contactAction, type FormState } from '@/app/actions/public';
import { PushEvent } from '@/components/tracking/PushEvent';
import { CONTACT_SUBJECTS, type ContactSubject } from '@/lib/contact/subjects';
import { generateLeadEvent } from '@/lib/tracking/datalayer';

/** One form for everybody (phase 18), on /contact and, with the subject already chosen, on /wedstrijden. */
export function ContactForm({ subject: initial }: { subject?: ContactSubject }) {
  const [subject, setSubject] = useState<ContactSubject | ''>(initial ?? '');
  const [state, action, pending] = useActionState<FormState, FormData>(contactAction, { status: 'idle' });
  if (state.status === 'ok')
    return (
      <div className="blk" role="status">
        <h3 className="mb-2">Bedankt</h3>
        <p className="m-0">{state.message}</p>
        {state.lead && <PushEvent event={generateLeadEvent()} />}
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
      <div className="grid items-start gap-x-3 sm:grid-cols-2">
        {field('firstName', 'Voornaam', { required: true, autoComplete: 'given-name', maxLength: 50 })}
        {field('lastName', 'Familienaam', { required: true, autoComplete: 'family-name', maxLength: 50 })}
      </div>
      {field('email', 'E-mailadres', { required: true, type: 'email', autoComplete: 'email' })}
      <div className="fld">
        <label htmlFor="c-subject">Onderwerp</label>
        <select
          id="c-subject"
          name="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value as ContactSubject)}
          aria-invalid={!!err('subject') || undefined}
          aria-describedby={err('subject') ? 'c-subject-err' : undefined}
        >
          <option value="" disabled>
            Kies een onderwerp
          </option>
          {Object.entries(CONTACT_SUBJECTS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {err('subject') && (
          <small id="c-subject-err" className="err">
            {err('subject')}
          </small>
        )}
      </div>
      {field('orderNumber', 'Bestelnummer (optioneel)', { maxLength: 30, autoComplete: 'off', placeholder: 'TP-…' })}
      {subject === 'samenwerking' && field('organisation', 'Wedstrijd of club (optioneel)', { maxLength: 150 })}
      <div className="fld">
        <label htmlFor="c-message">Bericht</label>
        <textarea id="c-message" name="message" required maxLength={3000} aria-invalid={!!err('message') || undefined} aria-describedby={err('message') ? 'c-message-err' : undefined} />
        {err('message') && (
          <small id="c-message-err" className="err">
            {err('message')}
          </small>
        )}
      </div>
      {state.status === 'error' && (
        <p role="alert" className="err">
          {state.message}
        </p>
      )}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Even geduld…' : 'Versturen'}
      </button>
      <p className="muted mt-3 text-sm">
        Je bericht komt bij Taper terecht en wordt persoonlijk beantwoord. Je krijgt een kopie per mail. We gebruiken je gegevens alleen om je te antwoorden.
      </p>
    </form>
  );
}

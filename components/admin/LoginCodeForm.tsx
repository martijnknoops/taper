'use client';

import { useActionState } from 'react';
import { requestCodeAction, verifyCodeAction } from '@/app/beheer/actions';

/**
 * Login in two steps: ask for a code by mail, then type the digits. The code only travels in the POST body of the
 * server action: never in the URL, never stored.
 */
export function LoginCodeForm() {
  const [requested, requestAction, requesting] = useActionState(requestCodeAction, {});
  const [verified, verifyAction, verifying] = useActionState(verifyCodeAction, {});
  const { email, sentAt } = requested;

  if (!email || !sentAt)
    return (
      <form action={requestAction} className="grid gap-2">
        <div className="fld">
          <label htmlFor="email">E-mailadres</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <button className="btn" disabled={requesting}>
          Stuur me een inlogcode
        </button>
        <FormError text={requested.error} />
      </form>
    );

  // An error about the previous code disappears once a new one is requested.
  const codeError = verified.sentAt === sentAt ? verified.error : undefined;
  return (
    <div className="grid gap-4">
      <p role="status">Als {email} toegang heeft, krijg je zo een mail met een inlogcode. Vul hieronder de code uit je mail in.</p>
      <form action={verifyAction} className="grid gap-2">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="sentAt" value={sentAt} />
        <div className="fld">
          <label htmlFor="code">De code uit je mail</label>
          <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={24} required autoFocus />
        </div>
        <button className="btn" disabled={verifying}>
          Inloggen
        </button>
        <FormError text={codeError} />
      </form>
      <form action={requestAction} className="grid gap-2">
        <input type="hidden" name="email" value={email} />
        <p className="muted">Geen mail gekregen? Kijk bij je spam, of wacht een minuut en vraag een nieuwe code aan.</p>
        <button className="btn btn-alt" disabled={requesting}>
          Stuur een nieuwe code
        </button>
        <FormError text={requested.error} />
      </form>
      {/* A full page load on purpose: it clears the form state. */}
      <button type="button" className="btn btn-sm btn-alt justify-self-start" onClick={() => window.location.reload()}>
        Ander e-mailadres gebruiken
      </button>
    </div>
  );
}

function FormError({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="err">
      {text}
    </p>
  );
}

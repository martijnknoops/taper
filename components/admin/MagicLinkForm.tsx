'use client';

import { useActionState } from 'react';
import { magicLinkAction } from '@/app/beheer/actions';

export function MagicLinkForm() {
  const [state, action, pending] = useActionState(magicLinkAction, {});
  return (
    <form action={action} className="grid gap-2">
      <div className="fld">
        <label htmlFor="email">E-mailadres</label>
        <input id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <button className="btn" disabled={pending}>
        Stuur me een inloglink
      </button>
      {state.ok && <p role="status">{state.ok}</p>}
      {state.error && (
        <p role="alert" className="err">
          {state.error}
        </p>
      )}
    </form>
  );
}

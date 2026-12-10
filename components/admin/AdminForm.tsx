'use client';

import { useActionState } from 'react';
import type { ActionState } from '@/app/beheer/actions';

/** Form for an admin server action that returns { ok } or { error }. */
export function AdminForm({
  action,
  children,
  className = '',
  confirmText,
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  /** Asks for an explicit second confirmation in the form itself (no browser dialog). */
  confirmText?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className={className}>
      <fieldset disabled={pending} className="m-0 grid gap-2 border-0 p-0">
        {children}
        {confirmText && (
          <label className="tog text-sm">
            <input type="checkbox" required name="bevestigd" />
            {confirmText}
          </label>
        )}
      </fieldset>
      {state.ok && (
        <p role="status" className="mt-2 text-sm font-semibold text-green-700">
          {state.ok}
        </p>
      )}
      {state.error && (
        <p role="alert" className="err mt-2">
          {state.error}
        </p>
      )}
    </form>
  );
}

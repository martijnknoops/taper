'use client';

import { useState } from 'react';

/** Copies a text to the clipboard and says so on the button. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'klaar' | 'gekopieerd' | 'mislukt'>('klaar');
  return (
    <button
      type="button"
      className="btn btn-sm btn-alt"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState('gekopieerd');
        } catch {
          setState('mislukt');
        }
        setTimeout(() => setState('klaar'), 2000);
      }}
    >
      <span aria-live="polite">{state === 'klaar' ? 'Kopieer' : state === 'gekopieerd' ? 'Gekopieerd' : 'Selecteer zelf'}</span>
    </button>
  );
}

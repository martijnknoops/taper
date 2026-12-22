'use client';

import Link from 'next/link';

/** Last resort when even the root layout fails. Must render its own <html> and <body>. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="nl">
      <body style={{ fontFamily: 'system-ui, sans-serif', background: '#f7f5f0', color: '#16213a', padding: '10vh 6vw' }}>
        <h1>Er liep iets mis</h1>
        <p>Probeer het zo meteen opnieuw. Blijft het misgaan? Laat het ons weten via de <Link href="/contact">contactpagina</Link>.</p>
        <button type="button" onClick={() => reset()} style={{ background: '#ffd400', border: 0, borderRadius: 999, padding: '14px 24px', fontWeight: 600 }}>
          Opnieuw proberen
        </button>
      </body>
    </html>
  );
}

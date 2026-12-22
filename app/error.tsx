'use client';

import Link from 'next/link';

/** 500: shown when a page crashes. No technical details for visitors (they are in the server log). */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="inhoud" className="band">
      <div className="wrap max-w-[640px]">
        <p className="muted font-titel text-xl font-bold">500</p>
        <h1 className="text-[clamp(32px,5vw,52px)]">Er liep iets mis</h1>
        <p className="mt-4 text-lg">Dat ligt aan ons, niet aan jou. Probeer het zo meteen opnieuw. Blijft het misgaan? Laat het ons weten via de <Link href="/contact">contactpagina</Link>.</p>
        <div className="flex flex-wrap gap-3">
          <button className="btn" type="button" onClick={() => reset()}>
            Opnieuw proberen
          </button>
          <Link className="btn btn-alt" href="/">
            Naar de homepage
          </Link>
        </div>
      </div>
    </main>
  );
}

import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';

export const metadata: Metadata = pageMetadata('/je-route-exporteren');

/**
 * Sources (checked 14 December 2026, see docs/beslissingen.md):
 * - Strava: https://support.strava.com/hc/en-us/articles/216918437-Exporting-your-Data-and-Bulk-Export
 * - Garmin: https://support.garmin.com/en-US/?faq=W1TvTPW8JZ6LfJSfK512Q8
 * Other platforms (Polar, Suunto, COROS, Wahoo, Apple, Komoot) are left out: their official support pages could not be
 * read from the build container, and the brief says to leave a platform out without an official source.
 * No logos of Strava or Garmin: names in text only.
 */
const LAST_CHECKED = '14 december 2026';

const PLATFORMS = [
  {
    id: 'strava',
    name: 'Strava',
    where: 'Alleen op de Strava-website, op een computer of in de browser van je gsm. In de app kan het niet.',
    steps: [
      'Ga naar strava.com en meld je aan.',
      'Open je eigen activiteit.',
      'Klik op het menu met de drie puntjes naast de activiteit.',
      'Kies “Export GPX” of “Export Original”.',
    ],
    result:
      'Met “Export GPX” krijg je een GPX-bestand. “Export Original” geeft het bestand zoals het oorspronkelijk naar Strava ging, vaak een FIT-bestand. Allebei goed.',
    note: 'Heeft je activiteit geen GPS-gegevens, dan is het bestand leeg of onleesbaar.',
  },
  {
    id: 'garmin',
    name: 'Garmin Connect',
    where: 'Op een computer, via connect.garmin.com.',
    steps: [
      'Meld je aan op connect.garmin.com.',
      'Open de activiteit.',
      'Klik op het tandwiel rechtsboven.',
      'Kies “Export to GPX”, of exporteer het originele bestand.',
    ],
    result:
      'Met “Export to GPX” krijg je meteen een GPX-bestand. Het originele bestand komt als zip met een FIT-bestand erin: pak de zip eerst uit en kies dan het FIT-bestand.',
    note: null,
  },
] as const;

export default function ExportPage() {
  return (
    <section className="band">
      <div className="wrap max-w-[820px]">
        <h1>Zo haal je je route uit je app</h1>
        <p className="muted mt-2 text-sm" data-testid="laatst-gecontroleerd">
          Laatst gecontroleerd op {LAST_CHECKED}. Apps veranderen soms hun menu&apos;s; vind je een knop niet meer, laat het ons weten via de{' '}
          <Link href="/contact">contactpagina</Link>.
        </p>
        <p className="mt-6 text-lg">
          Voor je poster heb je één bestand van je activiteit nodig: een <strong>GPX</strong>- of een <strong>FIT</strong>-bestand. Beide zijn
          goed. Zo vind je het:
        </p>

        <nav aria-label="Platformen" className="mt-4 flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <a key={p.id} href={`#${p.id}`} className="chip no-underline">
              {p.name}
            </a>
          ))}
        </nav>

        {PLATFORMS.map((p) => (
          <article key={p.id} id={p.id} className="blk mt-6" aria-labelledby={`h-${p.id}`}>
            <h2 id={`h-${p.id}`} className="text-[26px]">
              {p.name}
            </h2>
            <p className="muted mt-2">{p.where}</p>
            <ol className="mt-3 grid list-decimal gap-1 pl-6">
              {p.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p className="mt-3">
              <strong>Wat je krijgt:</strong> {p.result}
            </p>
            {p.note && <p className="muted m-0 text-[15px]">{p.note}</p>}
          </article>
        ))}

        <h2 className="mt-10 text-[26px]">Een ander horloge of een andere app?</h2>
        <p className="mt-3">
          Zoek in je app naar &ldquo;exporteren&rdquo;, &ldquo;delen als bestand&rdquo; of &ldquo;GPX&rdquo;. Synchroniseert je horloge met
          Strava, dan kan je het bestand ook via Strava downloaden zoals hierboven.
        </p>

        <h2 className="mt-10 text-[26px]">Goed om te weten</h2>
        <ul className="mt-3 grid list-disc gap-2 pl-6">
          <li>Kies een activiteit met GPS. Een loop op de loopband of een rit op de rollen heeft geen route om te tekenen.</li>
          <li>
            Je bestand blijft op je toestel. Taper leest het <strong>in je browser</strong>; het wordt nooit naar ons verstuurd of bewaard.
          </li>
          <li>
            Start en einde van je route worden automatisch ingekort, zodat je thuisadres niet op de poster staat. &ldquo;Start&rdquo; op de
            poster is dus het begin van de ingekorte route, niet je voordeur.
          </li>
        </ul>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/maak" className="btn">
            Maak je poster
          </Link>
          <Link href="/vragen" className="btn btn-alt">
            Meer vragen
          </Link>
        </div>
      </div>
    </section>
  );
}

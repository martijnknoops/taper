import type { Metadata } from 'next';
import Link from 'next/link';
import { pageMetadata } from '@/lib/page-meta';
import { Contact } from '@/components/site/Contact';
import { EXAMPLE_RACES } from '@/content/wedstrijden';

export const metadata: Metadata = pageMetadata('/wedstrijden');

/**
 * Regional findability (phase 13): one page that names where Taper delivers and a few well-known races as plain
 * text, instead of near-identical "poster <city>" pages (which search engines treat as spam). The races
 * (content/wedstrijden.ts) are examples of what a customer can make from their own route, never partners.
 */
export default function WedstrijdenPage() {
  const races = EXAMPLE_RACES.slice(0, -1).join(', ') + ' of ' + EXAMPLE_RACES[EXAMPLE_RACES.length - 1];
  return (
    <>
      <section className="band">
        <div className="wrap max-w-[900px]">
          <h1>Je wedstrijd op een poster</h1>
          <p className="mt-4 max-w-[62ch] text-lg">
            Liep, wandelde, fietste of zwom je een wedstrijd in België of Nederland? Upload het GPX- of FIT-bestand van je horloge of app en Taper maakt er
            een poster van, met je eigen route, je tijd en een kort verhaal. We leveren in België en Nederland.
          </p>
          <p className="max-w-[62ch]" data-testid="voorbeeldwedstrijden">
            Bijvoorbeeld van {races}: elke wedstrijd waarvan je zelf een bestand hebt, kan.
          </p>
          <p className="muted max-w-[62ch] text-sm">
            Taper is geen partner van deze wedstrijden en werkt niet samen met de organisatoren. Je poster komt uit je eigen bestand.
          </p>
          <Link className="btn mt-2" href="/maak">
            Maak je poster
          </Link>
        </div>
      </section>
      <section className="band pt-0" aria-labelledby="h-organisatoren">
        <div className="wrap grid items-start gap-[clamp(24px,5vw,80px)] md:grid-cols-2">
          <div>
            <h2 id="h-organisatoren">Een finisherposter voor jouw wedstrijd</h2>
            <p className="mt-4 text-lg">
              Organiseer je een loop, fietstocht of triatlon? Samen maken we een officiële poster met het parcours, die elke deelnemer met zijn
              eigen tijd en verhaal kan bestellen.
            </p>
            <p className="muted">Dit bouwen we later uit. Wil je erbij zijn, laat dan iets weten.</p>
          </div>
          <Contact subject="samenwerking" />
        </div>
      </section>
    </>
  );
}

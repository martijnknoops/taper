import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ZONE3_ENABLED } from '@/lib/features';
import { Poster } from '@/components/poster/Poster';
import { demoZone3Config } from '@/lib/poster/demo-config';
import { PRICES, formatEuro, type Format } from '@/lib/pricing';

// Zone 3 is parked (phase 11b): while ZONE3_ENABLED is off this page is a 404, without its title or description.
export const metadata: Metadata = ZONE3_ENABLED
  ? { title: 'Zone 3-collectie', description: 'Zone 3: het hoogteprofiel van je route als kunstwerk, in gestapelde lijnen of ringen.' }
  : {};

/** "€ 49, ingelijst € 89", or "Prijs volgt." while a Zone 3 price is still TODO (lib/pricing.ts). */
function priceText(f: Format): string {
  const loose = PRICES.zone3.poster[f];
  const framed = PRICES.zone3.framed[f];
  if (loose === null || framed === null) return 'Prijs volgt.';
  return `${formatEuro(loose)}, ingelijst ${formatEuro(framed)}`;
}

export default function Zone3Page() {
  if (!ZONE3_ENABLED) notFound();
  const lines = demoZone3Config('trail', { style: 'lijnen', lines: 44 }, { msg: '' });
  const rings = demoZone3Config('trail', { style: 'ringen', lines: 36, background: 'donker' }, { msg: '' });
  const wide = demoZone3Config('trail', { style: 'lijnen', lines: 60, background: 'donker', silhouette: true }, { msg: '', sub: '' }, { orientation: 'liggend' });
  return (
    <>
      <section className="band">
        <div className="wrap grid items-center gap-[clamp(24px,5vw,80px)] md:grid-cols-2">
          <div>
            <h1>Zone 3</h1>
            <p className="slogan mb-5 mt-2 text-2xl">Elke helling, in lijnen.</p>
            <p className="text-lg">
              Zone 3 is de tempozone: net harder dan comfortabel. Daar voel je elke helling. Daarom draait deze collectie niet om de kaart, maar
              om het hoogteprofiel van je route.
            </p>
            <p className="text-lg">
              We delen je route in gelijke stukken. Elk stuk wordt één lijn met zijn eigen hoogteverloop. Van boven naar onder lees je je
              wedstrijd, van start tot finish.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link className="btn" href="/maak?collectie=zone3">
                Ontwerp je Zone 3-poster
              </Link>
            </div>
          </div>
          <figure className="m-0 justify-self-center">
            <div className="w-[min(100%,360px)]">
              <Poster config={lines} frame="zwart" label="Voorbeeldposter Zone 3: gestapelde lijnen" />
            </div>
            <figcaption className="muted mt-3.5 text-center text-sm">Gestapelde lijnen · verzonnen route</figcaption>
          </figure>
        </div>
      </section>

      <section className="band pt-0">
        <div className="wrap">
          <h2>Twee stijlen</h2>
          <div className="mt-7 grid gap-6 md:grid-cols-2">
            <div className="blk grid content-start gap-3">
              <h3>Gestapelde lijnen</h3>
              <p className="muted m-0">
                Standaard 40 lijnen, kies zelf tussen 20 en 80. De lijnen liggen licht over elkaar, zodat er een landschap ontstaat: bovenaan je
                start, onderaan je finish.
              </p>
            </div>
            <div className="blk grid content-start gap-3">
              <h3>Ringen</h3>
              <p className="muted m-0">
                Dezelfde stukken, maar als ringen rond een middelpunt. De start ligt binnenin, de finish aan de buitenkant. Een vingerafdruk van
                je rit.
              </p>
              <div className="w-[min(100%,220px)]">
                <Poster config={rings} label="Voorbeeldposter Zone 3: ringen op een donkere achtergrond" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band bg-card">
        <div className="wrap grid items-center gap-[clamp(24px,4vw,64px)] md:grid-cols-[1fr_1.2fr]">
          <div>
            <h2>Eerlijk getekend</h2>
            <p className="mt-4 text-lg">
              Met de versterking maak je de lijnen hoger, zodat ook een vlakke route iets laat zien. Alle lijnen krijgen dezelfde schaal: een
              hogere heuvel is altijd hoger op je poster. De hoogtemeters die erop staan, blijven de echte uit je eigen bestand.
            </p>
            <p className="muted">
              Je hebt een GPX- of FIT-bestand met hoogtegegevens nodig. Zonder hoogte lukt Zone 3 niet; Zone 2 dan wel. Een triatlon of een
              meerdaagse kan ook: elk onderdeel of elke etappe krijgt een eigen kleur.
            </p>
          </div>
          <figure className="m-0">
            <Poster config={wide} label="Voorbeeldposter Zone 3, liggend, met silhouet van de route" />
            <figcaption className="muted mt-3.5 text-center text-sm">Liggend, donker, met silhouet · verzonnen route</figcaption>
          </figure>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Prijzen</h2>
          <ul className="mt-5 grid list-none gap-2 p-0 text-lg" data-testid="zone3-prijzen">
            <li>
              <b>Poster 30 × 40:</b> {priceText('30x40')}
            </li>
            <li>
              <b>Poster 50 × 70:</b> {priceText('50x70')}
            </li>
          </ul>
          <p className="muted mt-3 text-sm">Ontwerpen kan al, bestellen zodra de prijs bekend is. Zelfde papier en lijsten als Zone 2.</p>
        </div>
      </section>
    </>
  );
}

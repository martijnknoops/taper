import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { PriceTable } from '@/components/site/PriceTable';
import { FORMATS, FRAMES, PAPERS, PRICES, formatEuro, type Frame } from '@/lib/pricing';
import { FRAME_LABELS } from '@/lib/frame-labels';
import { env } from '@/lib/env';
import { JsonLd } from '@/components/site/JsonLd';
import { ShortFacts } from '@/components/site/ShortFacts';
import { SfeerBeeld } from '@/components/site/Sfeer';
import { zone2ProductJsonLd } from '@/lib/structured-data';
import { sfeerImages } from '@/lib/sfeer';

export const metadata: Metadata = pageMetadata('/formaten');

/**
 * Real data only: sizes, papers, frames and prices from lib/pricing.ts; bleed from PRINT_BLEED_MM (lib/env.ts);
 * the print file is a vector PDF (lib/print/pdf.ts). Paper weight, frame details and glazing are not known yet:
 * they stay TODO until the Gelato products are chosen (lib/integrations/print/products.ts is still all TODO).
 */
export default function FormatenPage() {
  const frames = (Object.keys(FRAMES) as Frame[]).filter((f) => f !== 'geen');
  const [wall] = sfeerImages('formaten');
  return (
    <section className="band">
      <JsonLd data={zone2ProductJsonLd('/formaten')} />
      <div className="wrap max-w-[900px]">
        <h1>Formaten, papier en lijsten</h1>
        <p className="mt-4 max-w-[60ch] text-lg">
          Twee formaten, twee papiersoorten en drie lijsten. Bewust weinig keuze, zodat elke combinatie goed is.
        </p>
        <ShortFacts className="mt-3 max-w-[68ch] text-[15px]" />

        <h2 className="mt-10 text-[28px]">Formaten en prijzen</h2>
        <PriceTable />

        {wall && (
          <div className="mt-8" data-testid="sfeer-formaten">
            <SfeerBeeld image={wall} sizes="(min-width: 960px) 900px, 92vw" className="rounded-2xl" />
          </div>
        )}

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="blk">
            <h2 className="text-[22px]">Formaat</h2>
            <ul className="mt-3 grid list-disc gap-1 pl-5">
              {Object.values(FORMATS).map((f) => (
                <li key={f.label}>
                  {f.label} ({f.widthMm / 10} × {f.heightMm / 10} cm)
                </li>
              ))}
            </ul>
            <p className="muted mb-0 mt-3 text-[15px]">
              Elke poster kan <strong>staand of liggend</strong>. Je kiest het in de editor; de prijs is dezelfde.
            </p>
          </div>
          <div className="blk">
            <h2 className="text-[22px]">Papier</h2>
            <ul className="mt-3 grid list-disc gap-1 pl-5">
              <li>{PAPERS.mat.label}: zonder glans, rustig onder elk licht.</li>
              <li>
                {PAPERS.zijdeglans.label}: met een lichte glans
                {PRICES.zijdeglansSurcharge > 0 ? `, ${formatEuro(PRICES.zijdeglansSurcharge)} extra` : ''}.
              </li>
            </ul>
            <p className="muted mb-0 mt-3 text-[15px]">
              Overal hetzelfde Premium-papier van 200 g/m², ook in een lijst. Mat of zijdeglans kost hetzelfde.
            </p>
          </div>
          <div className="blk">
            <h2 className="text-[22px]">Lijsten</h2>
            <ul className="mt-3 grid list-disc gap-1 pl-5">
              {frames.map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <span className="sw" style={{ background: FRAMES[f].colour ?? undefined }} aria-hidden />
                  {FRAME_LABELS[f]}
                </li>
              ))}
            </ul>
            <p className="muted mb-0 mt-3 text-[15px]">
              Voor beide formaten: een houten lijst met plexiglas, klaar om op te hangen. Eén prijs per formaat, welke kleur je ook kiest.
            </p>
          </div>
          {/* The digital version stays hidden while it has no price (price brief 14 December 2026). */}
          {PRICES.digital !== null && (
            <div className="blk">
              <h2 className="text-[22px]">Digitale versie</h2>
              <p className="mt-3">Een bestand om zelf te printen, {formatEuro(PRICES.digital)}.</p>
            </div>
          )}
        </div>

        <h2 className="mt-10 text-[28px]">Wat je mag verwachten van de print</h2>
        <ul className="mt-3 grid list-disc gap-2 pl-6 text-[17px]">
          <li>
            <strong>Scherp op elk formaat.</strong> Je poster gaat als vectorbestand naar de drukker: lijnen en letters worden niet wazig als
            ze groter worden.
          </li>
          <li>
            <strong>Zoals in de editor.</strong> Het printbestand komt uit dezelfde tekening als het voorbeeld op je scherm, met{' '}
            {env().PRINT_BLEED_MM} mm extra rand die bij het snijden wegvalt.
          </li>
          <li>
            <strong>Kleuren kunnen licht afwijken.</strong> Een scherm geeft licht, papier weerkaatst het. Vooral felle kleuren ogen op papier
            iets rustiger.
          </li>
          <li>
            <strong>Een tekening, geen landkaart.</strong> Je route is een getekende lijn op een sobere achtergrond (bijvoorbeeld puntjes of
            een raster), zonder straten of luchtfoto.
          </li>
        </ul>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/maak" className="btn">
            Maak je poster
          </Link>
          <Link href="/verzending-en-retour" className="btn btn-alt">
            Levering en retour
          </Link>
        </div>
      </div>
    </section>
  );
}

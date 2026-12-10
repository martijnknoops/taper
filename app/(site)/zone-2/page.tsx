import type { Metadata } from 'next';
import Link from 'next/link';
import { Poster } from '@/components/poster/Poster';
import { WaitlistForm } from '@/components/site/WaitlistForm';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { PRICES, formatEuro } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Zone 2-collectie', description: 'Zone 2: de zone waarin je sterker wordt. De eerste collectie van Taper.' };

const ZONES = [
  ['Zone 5', 4, 'maximaal'],
  ['Zone 4', 8, 'drempel'],
  ['Zone 3', 10, 'tempo'],
  ['Zone 2', 80, 'duur'],
  ['Zone 1', 20, 'herstel'],
] as const;

export default function Zone2Page() {
  const mini1 = demoPosterConfig('half', { style: 'bospad', showStory: false, marks: false }, { sub: '' });
  const mini2 = demoPosterConfig('ten', { style: 'basis', showStory: false, marks: false }, { title: 'Eerste 10 km', sub: '', name: '' });
  return (
    <>
      <section className="band">
        <div className="wrap grid items-center gap-[clamp(24px,5vw,80px)] md:grid-cols-2">
          <div>
            <h1>Zone 2</h1>
            <p className="slogan mb-5 mt-2 text-2xl">De zone waarin je sterker wordt.</p>
            <p className="text-lg">
              Zone 2 is de rustige hartslagzone waarin duursporters het grootste deel van hun training doen, vaak rond 80%. Geen
              spectaculaire intervallen, wel kilometers die een basis leggen. Je merkt het niet op één dag, maar wel op de dag van je race.
            </p>
            <p className="text-lg">
              Daarom heet onze eerste collectie zo. Een Taper-poster gaat over die ene dag, maar toont eigenlijk alles wat eraan voorafging.
            </p>
          </div>
          <figure className="blk m-0" aria-labelledby="zones-cap">
            <div id="zones-cap" className="lab">
              Hartslagzones, ruwe verdeling van een duurtraining
            </div>
            <div className="mt-3 grid gap-2">
              {ZONES.map(([z, w, l]) => (
                <div key={z} className={`grid grid-cols-[5.5em_minmax(0,1fr)_6.5em] items-center gap-3 text-sm ${z === 'Zone 2' ? 'font-semibold' : ''}`}>
                  <span>{z}</span>
                  <div className={`h-[30px] rounded-md ${z === 'Zone 2' ? 'bg-geel' : 'bg-inkt/15'}`} style={{ width: `${w}%` }} />
                  <span className="muted text-right">{l}</span>
                </div>
              ))}
            </div>
            <figcaption className="muted mt-3 text-[13px]">Illustratie, geen trainingsadvies. De verdeling verschilt per sporter en schema.</figcaption>
          </figure>
        </div>
      </section>
      <section className="band pt-0">
        <div className="wrap">
          <h2>De collectie</h2>
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Product title="Poster 30 × 40" text={`${formatEuro(PRICES.poster['30x40'])}, ingelijst ${formatEuro(PRICES.framed['30x40'])}`}>
              <div className="w-[120px]">
                <Poster config={mini1} />
              </div>
            </Product>
            <Product title="Poster 50 × 70" text={`${formatEuro(PRICES.poster['50x70'])}, ingelijst ${formatEuro(PRICES.framed['50x70'])}`}>
              <div className="w-[140px]">
                <Poster config={mini2} format="50x70" frame="zwart" />
              </div>
            </Product>
            <Product title="Digitale versie" text="Om zelf te printen of te delen. Prijs volgt.">
              <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden="true">
                <rect x="16" y="6" width="48" height="64" rx="4" fill="none" stroke="currentColor" strokeWidth="3" />
                <path d="M40 28v24M30 44l10 10 10-10" fill="none" stroke="#e6b800" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Product>
            <Product title="Zone 2-sokken" text="Binnenkort als beperkte pre-order. Zet je op de wachtlijst." soon href="#wachtlijst" cta="Wachtlijst">
              <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden="true">
                <path d="M30 8h22v34l14 14c4 4 2 14-8 14H34c-6 0-10-4-10-10V8z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                <path d="M30 18h22" stroke="#e6b800" strokeWidth="4" />
              </svg>
            </Product>
          </div>
        </div>
      </section>
      <section className="band bg-card" id="wachtlijst">
        <div className="wrap">
          <WaitlistForm
            source="zone-2"
            title="De eerste sokken-drop"
            text="De Zone 2-sokken komen als beperkte pre-order: je bestelt vooraf, en we laten precies zoveel paar maken als er besteld zijn. Wie op de lijst staat, hoort het als eerste."
          />
        </div>
      </section>
    </>
  );
}

function Product({ title, text, children, soon, href = '/maak', cta = 'Ontwerp' }: { title: string; text: string; children: React.ReactNode; soon?: boolean; href?: string; cta?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 rounded-[14px] border border-rule bg-card p-5 ${soon ? 'border-dashed' : ''}`}>
      <div className="mb-2.5 grid h-[200px] place-items-center rounded-[10px] bg-muur">{children}</div>
      <b className="font-titel text-[22px]">{title}</b>
      <p className="muted m-0 text-[15px]">{text}</p>
      <Link className="btn btn-alt mt-3" href={href}>
        {cta}
      </Link>
    </div>
  );
}

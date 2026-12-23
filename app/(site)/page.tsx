import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { Poster } from '@/components/poster/Poster';
import { PriceTable } from '@/components/site/PriceTable';
import { demoPosterConfig, demoZone3Config } from '@/lib/poster/demo-config';
import { HOME_HERO, ZONE3_ENABLED } from '@/lib/features';
import { HeroKlassiek } from '@/components/site/HeroKlassiek';
import { HeroScene } from '@/components/site/HeroScene';
import { preloadSloganFont } from '@/lib/web-fonts';
import { JsonLd } from '@/components/site/JsonLd';
import { ShortFacts } from '@/components/site/ShortFacts';
import { SfeerBeeld } from '@/components/site/Sfeer';
import { organizationJsonLd } from '@/lib/structured-data';
import { sfeerImages } from '@/lib/sfeer';

export const metadata: Metadata = pageMetadata('/');

export default function HomePage() {
  preloadSloganFont();
  const half = demoPosterConfig('half', { profile: true });
  // The two collections side by side only while Zone 3 is on (parked in phase 11b, see lib/features.ts).
  const collections = ZONE3_ENABLED
    ? [
        {
          href: '/zone-2',
          title: 'Zone 2',
          text: 'Je route op de kaart, met je cijfers en je verhaal. Zes stijlen.',
          config: demoPosterConfig('half', { style: 'bospad', showStory: false, marks: false }, { sub: '' }),
          label: 'Voorbeeldposter Zone 2',
        },
        {
          href: '/zone-3',
          title: 'Zone 3',
          text: 'Het hoogteprofiel van je route als kunst: gestapelde lijnen of ringen.',
          config: demoZone3Config('trail', { lines: 40 }, { sub: '', msg: '' }),
          label: 'Voorbeeldposter Zone 3',
        },
      ]
    : null;

  const [sfeer] = sfeerImages('home');
  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      {HOME_HERO === 'scene' ? <HeroScene config={half} /> : <HeroKlassiek config={half} />}

      {sfeer && (
        <section className="band pb-0" aria-label="Taper aan de muur" data-testid="sfeer-home">
          <div className="wrap">
            <SfeerBeeld image={sfeer} sizes="(min-width: 1280px) 1200px, 92vw" className="rounded-2xl" />
          </div>
        </section>
      )}

      {collections && (
        <section className="band" aria-labelledby="h-collecties">
          <div className="wrap">
            <h2 id="h-collecties">Twee collecties</h2>
            <div className="mt-7 grid gap-5 sm:grid-cols-2" data-testid="collecties">
              {collections.map((c) => (
                <Link
                  key={c.href}
                  href={c.href}
                  className="blk grid grid-cols-[110px_minmax(0,1fr)] items-center gap-5 text-inherit no-underline hover:border-inkt"
                >
                  <Poster config={c.config} label={c.label} />
                  <div>
                    <h3 className="text-2xl">{c.title}</h3>
                    <p className="muted mb-0 mt-1.5">{c.text}</p>
                  </div>
                </Link>
              ))}
            </div>
            <p className="muted mt-3 text-[13px]">
              Voorbeeldposters met verzonnen routes. Een triatlon of meerdaagse? Beide collecties kunnen meerdere routes
              op één poster zetten.
            </p>
          </div>
        </section>
      )}

      <section className="band">
        <div className="wrap">
          <h2>Zo werkt het</h2>
          <ol className="mt-8 grid list-none gap-[clamp(20px,3vw,48px)] p-0 md:grid-cols-3">
            {[
              [
                'Upload je route',
                'Een GPX- of FIT-bestand van je horloge, fietscomputer of app. Start en einde worden automatisch ingekort, zodat je adres niet op de poster staat.',
              ],
              [
                'Pas aan',
                'Kies een van de zes stijlen, lees het verhaal dat Taper voorstelt en maak het helemaal van jou. Je ziet elke wijziging meteen.',
              ],
              [
                'Wij printen en versturen',
                'Op premium papier, ingelijst als je wil, en geleverd in België en Nederland. Er gaat niets naar de drukker zonder jouw akkoord.',
              ],
            ].map(([title, text], i) => (
              <li key={title} className="border-t-2 border-inkt pt-[18px]">
                <span className="mb-3 inline-block border-b-[6px] border-geel pb-1 font-titel text-[40px] font-extrabold italic leading-none">
                  {i + 1}
                </span>
                <h3>{title}</h3>
                <p className="muted mt-2">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band bg-inkt-vast text-[#f7f5f0]">
        <div className="wrap grid items-center gap-[clamp(28px,5vw,80px)] md:grid-cols-2">
          <div>
            <h2>Elke poster krijgt een verhaal</h2>
            <p className="mt-4 text-lg opacity-85">
              Een kaart toont waar je was. Het verhaal vertelt hoe het ging. Taper leest je kilometertijden en schrijft
              er een paar zinnen bij: waar je het snelst was, waar het zwaar werd, hoe je tweede helft ging.
            </p>
            <ul className="mt-6 grid list-none gap-3 p-0">
              {[
                'Alle cijfers komen uit je eigen bestand, niets wordt verzonnen.',
                'Je kiest de toon: nuchter, trots of kort.',
                'Je past elk woord zelf aan voor je bestelt.',
              ].map((t) => (
                <li
                  key={t}
                  className="relative pl-[22px] before:absolute before:left-0 before:top-[.65em] before:size-2 before:rounded-full before:bg-geel"
                >
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="m-0 border-l-4 border-geel pl-6 font-titel text-[clamp(20px,2.6vw,30px)] font-medium leading-snug">
              {half.texts.story}
            </p>
            <p className="mt-3.5 text-[13px] opacity-70">Voorbeeldverhaal bij de halve marathon hierboven.</p>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Waarom Taper</h2>
          <div className="mt-8 grid gap-[clamp(20px,3vw,40px)] sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Met jouw verhaal', 'Geen losse kaart, maar een kaart met een kort verhaal over jouw race, rit of wandeltocht.'],
              [
                'Cadeau-klaar',
                'Ingelijst, ook op 50 × 70 cm, met een persoonlijke boodschap. De gever heeft geen login van de sporter nodig.',
              ],
              [
                'Klein en Belgisch',
                'Een Nederlandstalig merk met levering in België en Nederland. Geen anonieme posterfabriek.',
              ],
              [
                'Zes goede stijlen',
                'Liever zes stijlen die kloppen dan twaalf die je doen twijfelen. Premium papier en echte houten lijsten.',
              ],
            ].map(([t, d]) => (
              <div key={t} className="border-t border-rule pt-[18px]">
                <h3 className="mb-2 text-[19px]">{t}</h3>
                <p className="muted m-0">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band bg-card">
        <div className="wrap grid items-start gap-[clamp(24px,4vw,64px)] md:grid-cols-[1.2fr_1fr]">
          <div>
            <h2>Prijzen</h2>
            <PriceTable />
          </div>
          <div className="blk">
            <h3 className="mb-2 text-[26px]">Klaar om te beginnen?</h3>
            <p className="muted">Upload je route en je ziet je poster meteen. Bestellen doe je pas als alles klopt.</p>
            <Link className="btn mt-4" href="/maak">
              Maak je poster
            </Link>
          </div>
        </div>
      </section>

      {/* The full short facts (phase 13), moved here from the top block (assignment homepage-hero, 21 December 2026). */}
      <section className="band" aria-labelledby="h-kort">
        <div className="wrap">
          <h2 id="h-kort">In het kort</h2>
          <ShortFacts className="mt-5 max-w-[68ch]" />
        </div>
      </section>
    </>
  );
}

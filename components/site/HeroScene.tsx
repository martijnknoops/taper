import Link from 'next/link';
import { Poster } from '@/components/poster/Poster';
import { homeFacts } from '@/lib/home-facts';
import { PALETTES } from '@/lib/poster/render';
import type { PosterConfig } from '@/lib/poster/types';
import { SLOGAN } from '@/lib/site';
import { HeroPlayer } from './HeroPlayer';
import './hero-scene.css';

/**
 * Top of the homepage with HOME_HERO = 'scene' (lib/features.ts): a drawn wall in the light of the visitor's hour, with
 * the real poster on it. Everything is rendered on the server, in afternoon light and with a finished poster; HeroPlayer
 * only adds the hour and the replay. The drawing is CSS, decorative and hidden from screen readers.
 */
export function HeroScene({ config }: { config: PosterConfig }) {
  const f = config.facts;
  const pal = PALETTES[config.options.style];
  return (
    <section className="px-[max(5vw,16px)] pt-[clamp(16px,2.5vw,32px)]" aria-label="Jouw race, aan de muur" data-testid="hero-scene">
      <div className="mx-auto max-w-[1200px]">
        <HeroPlayer
          facts={{ distanceM: f.distanceM, durationS: f.durationS ?? 0, elevationGainM: f.elevationGainM ?? 0 }}
          accent={{ fill: pal.mark, border: pal.paper }}
          text={
            <>
              <h1>Jouw race, aan de muur.</h1>
              <p className="slogan m-0 mt-4 text-[clamp(19px,1.9vw,24px)]">{SLOGAN}</p>
              <p className="m-0 mt-4 max-w-[34ch] text-[clamp(17px,1.5vw,19px)] leading-snug">
                Je route op de kaart, met je cijfers en een kort verhaal. Voor jezelf of als cadeau.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link className="btn" href="/maak">
                  Maak je poster
                </Link>
                <Link className="btn btn-alt" href="/cadeau">
                  Geef het cadeau
                </Link>
              </div>
            </>
          }
          poster={<Poster config={config} frame="zwart" label="Voorbeeldposter: halve marathon" replay />}
        />
        <ul className="m-0 mt-6 grid list-none gap-x-6 gap-y-2 p-0 text-[15px] sm:grid-cols-2 lg:grid-cols-4" data-testid="home-feiten">
          {homeFacts().map((fact) => (
            <li key={fact} className="flex items-baseline gap-2.5">
              <span aria-hidden className="h-[3px] w-3 flex-none translate-y-[-4px] rounded-full bg-geel" />
              {fact}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

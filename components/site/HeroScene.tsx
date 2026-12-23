import type { CSSProperties } from 'react';
import Link from 'next/link';
import { preload } from 'react-dom';
import { Poster } from '@/components/poster/Poster';
import { HERO_OPENING, HERO_PHOTO, HERO_SIZES, heroSrcSet } from '@/lib/hero-photo';
import { homeFacts } from '@/lib/home-facts';
import { PALETTES } from '@/lib/poster/render';
import type { PosterConfig } from '@/lib/poster/types';
import { AI_CAPTION } from '@/lib/sfeer';
import { SLOGAN } from '@/lib/site';
import { preloadFont } from '@/lib/web-fonts';
import { HeroPlayer } from './HeroPlayer';
import './hero-scene.css';

/**
 * Top of the homepage with HOME_HERO = 'scene' (lib/features.ts): a photo of a room in the light of the visitor's hour,
 * with the real poster in the frame on the wall. Everything is rendered on the server, with the afternoon photo and a
 * finished poster; HeroPlayer only adds the hour and the replay.
 */
export function HeroScene({ config }: { config: PosterConfig }) {
  const f = config.facts;
  const pal = PALETTES[config.options.style];
  // The large title (hero-scene.css).
  preloadFont('Montserrat-800');
  // Docs: https://react.dev/reference/react-dom/preload
  preload('/hero/hero-middag-1344.avif', { as: 'image', type: 'image/avif', imageSrcSet: heroSrcSet('middag', 'avif'), imageSizes: HERO_SIZES, fetchPriority: 'high' });
  // The measurements for hero-scene.css, in pixels of the photo.
  const sizes = {
    '--foto-w': HERO_PHOTO.width,
    '--foto-h': HERO_PHOTO.height,
    '--op-x': HERO_OPENING.left,
    '--op-y': HERO_OPENING.top,
    '--op-w': HERO_OPENING.width,
    '--op-h': HERO_OPENING.height,
    '--papier': pal.paper,
  } as CSSProperties;
  return (
    <section className="px-[max(5vw,16px)] pt-[clamp(16px,2.5vw,32px)]" aria-label="Jouw race, aan de muur" data-testid="hero-scene">
      <div className="mx-auto max-w-[1200px]" style={sizes}>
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
          // 50 × 70: the same proportions as the opening of the frame.
          poster={<Poster config={config} format="50x70" label="Voorbeeldposter: halve marathon" replay />}
        />
        <div className="muted mt-2.5 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[13px]">
          <p className="m-0" data-testid="ai-bijschrift">
            {AI_CAPTION}
          </p>
          <p className="m-0">Voorbeeldposter met een verzonnen route en verzonnen gegevens.</p>
        </div>
        <ul className="m-0 mt-5 grid list-none gap-x-6 gap-y-2 p-0 text-[15px] sm:grid-cols-2 lg:grid-cols-4" data-testid="home-feiten">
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

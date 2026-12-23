import Link from 'next/link';
import { Poster } from '@/components/poster/Poster';
import { homeFacts } from '@/lib/home-facts';
import { STYLE_INFO } from '@/lib/poster/render';
import type { PosterConfig } from '@/lib/poster/types';
import { homeMix } from '@/lib/sfeer';
import { SLOGAN } from '@/lib/site';
import { SfeerBeeld } from './Sfeer';

/** Top of the homepage with HOME_HERO = 'klassiek' (lib/features.ts): text, and the poster between two mood photos. */
export function HeroKlassiek({ config: half }: { config: PosterConfig }) {
  // Two mood photos left and right of the poster (HOME_MIX in content/sfeer.ts); null = only the poster.
  const mix = homeMix();
  return (
    <>
      <section className="band pb-0">
        <div className="wrap grid items-end gap-[clamp(20px,4vw,64px)] md:grid-cols-[1.2fr_1fr]">
          <div>
            <h1>Jouw race, aan de muur.</h1>
            <p className="slogan mt-3.5 text-[clamp(22px,2.4vw,28px)]">{SLOGAN}</p>
          </div>
          <div>
            <p className="m-0 max-w-[40ch] text-[clamp(19px,1.8vw,22px)] leading-snug">
              Je route op de kaart, met je cijfers en een kort verhaal. Voor jezelf of als cadeau.
            </p>
            <ul className="m-0 mt-5 grid list-none gap-x-6 gap-y-2 p-0 text-[15px] sm:grid-cols-2" data-testid="home-feiten">
              {homeFacts().map((f) => (
                <li key={f} className="flex items-baseline gap-2.5">
                  <span aria-hidden className="h-[3px] w-3 flex-none translate-y-[-4px] rounded-full bg-geel" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link className="btn" href="/maak">
                Maak je poster
              </Link>
              <Link className="btn btn-alt" href="/cadeau">
                Geef het cadeau
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label={mix ? 'Taper aan de muur en een voorbeeldposter' : 'Voorbeeldposter'}
        data-testid="home-mix"
        className="mt-[clamp(32px,4vw,56px)] bg-muur px-[max(5vw,16px)] pb-[clamp(24px,3vw,40px)] pt-[clamp(32px,5vw,72px)]"
      >
        {/* Desktop: photo, poster, photo side by side, about the same height (the poster slightly larger). Narrow
            screens: below each other in the same order. Photos are never cropped (their own aspect ratio). */}
        <div
          className={
            mix
              ? 'mx-auto grid max-w-[1100px] grid-cols-1 items-center gap-[clamp(24px,4vw,56px)] md:grid-cols-[1fr_1.05fr_1fr]'
              : 'mx-auto max-w-[420px]'
          }
        >
          {mix && (
            <div className="mx-auto w-full max-w-[420px] md:max-w-none" data-testid="home-mix-beeld">
              <SfeerBeeld image={mix[0]} sizes="(min-width: 1100px) 340px, (min-width: 768px) 30vw, (min-width: 460px) 420px, 92vw" eager className="rounded-xl" />
            </div>
          )}
          <figure className="m-0 mx-auto w-full max-w-[420px] md:max-w-none" data-testid="home-mix-poster">
            <Poster config={half} frame="zwart" label="Voorbeeldposter: halve marathon" />
            <figcaption className="muted mt-3.5 text-center text-sm">Halve marathon · stijl {STYLE_INFO[half.options.style].label}</figcaption>
            <p className="muted mb-0 mt-1 text-center text-[13px]">Voorbeeldposter met een verzonnen route en verzonnen gegevens.</p>
          </figure>
          {mix && (
            <div className="mx-auto w-full max-w-[420px] md:max-w-none" data-testid="home-mix-beeld">
              <SfeerBeeld image={mix[1]} sizes="(min-width: 1100px) 340px, (min-width: 768px) 30vw, (min-width: 460px) 420px, 92vw" className="rounded-xl" />
            </div>
          )}
        </div>
      </section>
    </>
  );
}

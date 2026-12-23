'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { HERO_PHOTO, HERO_SIZES, heroSrcSet, lightAt, type Light } from '@/lib/hero-photo';
import { createReplay, type Replay, type ReplayFacts } from '@/lib/poster/replay';

const DURATION_MS = 6000;
const REDUCED = '(prefers-reduced-motion: reduce)';

/** Checks the hour every minute, so the light also changes while the page stays open. */
function watchClock(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  return () => clearInterval(timer);
}
const lightNow = (): Light => lightAt(new Date().getHours());
/** The server does not know the visitor's hour: the first render is always the afternoon. */
const lightOnServer = (): Light => 'middag';

/** Fast start, calm finish. */
const ease = (t: number) => 1 - Math.pow(1 - t, 1.6);

/**
 * The moving part of the homepage scene. `text` and `poster` come finished from the server. The replay works on the SVG
 * itself (lib/poster/replay.ts), not through React state, so nothing is rendered 60 times per second.
 */
export function HeroPlayer({ text, poster, facts, accent }: { text: ReactNode; poster: ReactNode; facts: ReplayFacts; accent: { fill: string; border: string } }) {
  const light = useSyncExternalStore(watchClock, lightNow, lightOnServer);
  // The room and the colour of the text change together, only when the photo is there.
  const [loaded, setLoaded] = useState<Light>('middag');
  const shown = loaded === light ? light : 'middag';
  const [playing, setPlaying] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const againButton = useRef<HTMLButtonElement>(null);
  const controls = useRef<{ start: () => void; stop: () => void } | null>(null);

  // Primitive dependencies: the objects are new on every render of the server part.
  const { distanceM, durationS, elevationGainM } = facts;
  const { fill, border } = accent;
  useEffect(() => {
    const el = stage.current;
    const svg = el?.querySelector<SVGSVGElement>('.poster-svg svg');
    const replay: Replay | null = svg ? createReplay(svg, { distanceM, durationS, elevationGainM }, { fill, border }) : null;
    if (!el || !replay) return;
    const reduced = window.matchMedia(REDUCED);
    let frame = 0;
    let played = 0;
    let last: number | null = null;
    let active = false;

    const stop = () => {
      cancelAnimationFrame(frame);
      active = false;
      replay.finish();
      setPlaying(false);
    };
    const tick = (now: number) => {
      played += last === null ? 0 : now - last;
      last = now;
      if (played >= DURATION_MS) return stop();
      replay.set(ease(played / DURATION_MS));
      frame = requestAnimationFrame(tick);
    };
    const resume = () => {
      cancelAnimationFrame(frame);
      last = null;
      if (active && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (reduced.matches) return;
      active = true;
      played = 0;
      replay.set(0);
      setPlaying(true);
      resume();
    };
    const onMotion = () => {
      if (reduced.matches) stop();
    };
    // The first time the poster is in view.
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        start();
      },
      { threshold: 0.35 },
    );
    seen.observe(svg!);
    document.addEventListener('visibilitychange', resume);
    reduced.addEventListener('change', onMotion);
    controls.current = { start, stop };
    return () => {
      controls.current = null;
      seen.disconnect();
      document.removeEventListener('visibilitychange', resume);
      reduced.removeEventListener('change', onMotion);
      cancelAnimationFrame(frame);
      replay.finish();
    };
  }, [distanceM, durationS, elevationGainM, fill, border]);

  const skip = useCallback(() => {
    controls.current?.stop();
    // The button disappears: keep the keyboard focus here.
    againButton.current?.focus();
  }, []);

  return (
    <div className="hs" data-licht={shown} data-testid="hero-muur">
      <div className="hs-tekst">
        {text}
        {/* Hidden with less motion: there is nothing to play then. */}
        <div className="mt-3 flex flex-wrap gap-x-5 motion-reduce:hidden">
          <button ref={againButton} type="button" className="hs-knop" onClick={() => controls.current?.start()}>
            Opnieuw afspelen
          </button>
          {playing && (
            <button type="button" className="hs-knop" onClick={skip}>
              Overslaan
            </button>
          )}
        </div>
      </div>
      <div className="hs-foto">
        <Photo light="middag" />
        {light !== 'middag' && <Photo key={light} light={light} ready={shown === light} onReady={() => setLoaded(light)} />}
        <i className="hs-tint" aria-hidden="true" />
        <div className="hs-poster" ref={stage} data-testid="hero-poster" data-speelt={playing}>
          {poster}
          <i className="hs-glas" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

/** The room, decorative. The afternoon comes with the page; another light lies on top and appears once it has loaded. */
function Photo({ light, ready = true, onReady }: { light: Light; ready?: boolean; onReady?: () => void }) {
  return (
    <picture data-foto={light} style={{ opacity: ready ? 1 : 0 }}>
      <source type="image/avif" srcSet={heroSrcSet(light, 'avif')} sizes={HERO_SIZES} />
      <img
        src={`/hero/hero-${light}-1344.webp`}
        srcSet={heroSrcSet(light, 'webp')}
        sizes={HERO_SIZES}
        width={HERO_PHOTO.width}
        height={HERO_PHOTO.height}
        alt=""
        fetchPriority="high"
        onLoad={onReady}
      />
    </picture>
  );
}

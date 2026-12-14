import { DEMO_ROUTES, type DemoRouteKey } from '@/lib/route/demo';
import { computeFacts } from '@/lib/route/facts';
import { templateStory } from '@/lib/story/template';
import { DEFAULT_OPTIONS, DEFAULT_ZONE3, type PosterConfig, type PosterOptions, type PosterTexts, type Tone, type Zone3Options } from './types';

/** Texts of the example posters from the test page. All data is invented. */
export const DEMO_TEXTS: Record<DemoRouteKey, Omit<PosterTexts, 'story'>> = {
  half: { title: 'Halve marathon', sub: 'Zondag 15 maart 2026 · door de Kempen', name: '', msg: '', start: 'Start en finish aan de markt' },
  ten: { title: 'Mijn eerste 10 km', sub: 'Zaterdag 4 april 2026 · Genk', name: 'Lotte', msg: '', start: 'Start aan het sportpark' },
  ride: { title: 'Gran Fondo', sub: 'Zondag 7 juni 2026 · Ardennen', name: '', msg: 'Elke meter verdiend.', start: 'Start' },
  trail: { title: 'Trailmarathon', sub: 'Zaterdag 12 september 2026 · Ardennen', name: '', msg: '', start: 'Start' },
};

const cache = new Map<DemoRouteKey, ReturnType<(typeof DEMO_ROUTES)[DemoRouteKey]>>();

export function demoPosterConfig(
  key: DemoRouteKey,
  options: Partial<PosterOptions> = {},
  texts: Partial<PosterTexts> = {},
  tone: Tone = 'nuchter',
): PosterConfig {
  if (!cache.has(key)) cache.set(key, DEMO_ROUTES[key]());
  const points = cache.get(key)!;
  const facts = computeFacts(points, null);
  return {
    version: 1,
    options: { ...DEFAULT_OPTIONS, ...options },
    texts: { ...DEMO_TEXTS[key], story: templateStory(facts, tone), ...texts },
    tone,
    storySource: 'sjabloon',
    route: { points, trimmedM: 0, demo: true },
    facts,
  };
}

/** Example Zone 3 poster (phase 11) from the same invented routes. */
export function demoZone3Config(
  key: DemoRouteKey,
  zone3: Partial<Zone3Options> = {},
  texts: Partial<PosterTexts> = {},
  extra: Partial<Pick<PosterConfig, 'orientation'>> & { options?: Partial<PosterOptions> } = {},
): PosterConfig {
  const base = demoPosterConfig(key, { showStory: false, ...extra.options }, texts);
  return { ...base, collection: 'zone3', orientation: extra.orientation ?? 'staand', zone3: { ...DEFAULT_ZONE3, ...zone3 } };
}

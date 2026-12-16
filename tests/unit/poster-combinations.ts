import type { PosterConfig, Orientation } from '@/lib/poster/types';
import type { Format } from '@/lib/pricing';
import { STAGES, TRIATHLON, multiConfig } from './fixtures';
import { tallMarathon } from './marathon';

/**
 * Every combination of phase 17 (part C): format, orientation, font, one or several routes, story, message, title.
 * Shared by tests/unit/poster-past.test.ts and scripts/poster-review.ts, so the pictures show exactly what is tested.
 */
export const FONTS = ['sportief', 'klassiek', 'strak'] as const;
export const ROUTES = ['een', 'triatlon', 'etappes'] as const;
export const MESSAGES = [0, 1, 2] as const;
export const TITLES = { kort: 'Marathon', lang: 'Marathon van Duisburg met Wim en de rest' } as const; // 40 = the longest allowed

/** A message of exactly 0, 1 or 2 lines; a line is shorter next to the map on a landscape poster, and the sporty font is narrow. */
const LANDSCAPE_TWO_LINES = {
  sportief: 'Tot aan de meet samen, zoals altijd, in regen en wind.',
  klassiek: 'Tot aan de meet samen, zoals altijd en overal.',
  strak: 'Tot aan de meet samen, zoals altijd.',
} as const;
const PORTRAIT_TWO_LINES = 'Tot aan de meet samen, zoals altijd. Op naar de volgende marathon, met of zonder regen!!!';
const message = (lines: 0 | 1 | 2, o: Orientation, font: (typeof FONTS)[number]) =>
  lines === 0 ? '' : lines === 1 ? 'Elke meter verdiend.' : o === 'liggend' ? LANDSCAPE_TWO_LINES[font] : PORTRAIT_TWO_LINES;

export interface Combination {
  id: string;
  format: Format;
  orientation: Orientation;
  font: (typeof FONTS)[number];
  route: (typeof ROUTES)[number];
  story: boolean;
  msg: 0 | 1 | 2;
  title: keyof typeof TITLES;
  config: PosterConfig;
}

export async function combinations(): Promise<Combination[]> {
  const base: Record<(typeof ROUTES)[number], PosterConfig> = {
    een: tallMarathon(),
    triatlon: await multiConfig(TRIATHLON, 'onderdelen'),
    etappes: await multiConfig(STAGES, 'etappes', { layout: 'raster' }),
  };
  const out: Combination[] = [];
  for (const route of ROUTES)
    for (const orientation of ['staand', 'liggend'] as const)
      for (const format of ['30x40', '50x70'] as const)
        for (const font of FONTS)
          for (const title of ['kort', 'lang'] as const)
            for (const story of [true, false])
              for (const msg of MESSAGES) {
                const b = base[route];
                out.push({
                  id: `${route} ${orientation} ${format} ${font} titel-${title} verhaal-${story ? 'aan' : 'uit'} boodschap-${msg}`,
                  format, orientation, font, route, story, msg, title,
                  config: {
                    ...b,
                    orientation,
                    options: { ...b.options, font, showStory: story },
                    texts: { ...b.texts, title: TITLES[title], sub: 'Zondag 18 mei 2025 · Duisburg', name: 'Testloper', msg: message(msg, orientation, font) },
                  },
                });
              }
  return out;
}

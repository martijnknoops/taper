/**
 * The photos of the homepage scene (components/site/HeroScene.tsx): the same room in three kinds of light, made with AI,
 * with an empty frame on the wall. `npm run hero` makes the files from the originals (scripts/hero-verwerken.ts).
 */
export const LIGHTS = ['ochtend', 'middag', 'avond'] as const;
export type Light = (typeof LIGHTS)[number];

/** By the visitor's own clock: morning 6 to 11, afternoon 11 to 17, otherwise evening and night. */
export function lightAt(hour: number): Light {
  if (hour >= 6 && hour < 11) return 'ochtend';
  return hour >= 11 && hour < 17 ? 'middag' : 'avond';
}

export const HERO_PHOTO = { width: 1344, height: 756 } as const;
/** Never wider than the original. */
export const HERO_WIDTHS = [640, 960, 1344] as const;

/**
 * The opening inside the black frame, in pixels of the photo. Measured on the brightness of all three originals
 * (23 December 2026): the same in each. New photos: measure again.
 */
export const HERO_OPENING = { left: 789, top: 138, width: 214, height: 303 } as const;

export function heroSrcSet(light: Light, ext: 'avif' | 'webp'): string {
  return HERO_WIDTHS.map((w) => `/hero/hero-${light}-${w}.${ext} ${w}w`).join(', ');
}

/** How wide the whole photo is drawn; on small screens it is cropped, so wider than the screen (hero-scene.css). */
export const HERO_SIZES = '(min-width: 1334px) 1200px, (min-width: 1024px) 90vw, (min-width: 640px) 189vw, 310vw';

/** The light in the homepage scene (components/site/HeroScene.tsx), by the visitor's own clock. */
export type Light = 'ochtend' | 'middag' | 'avond';

/** Morning 6 to 11, afternoon 11 to 17, otherwise evening and night. */
export function lightAt(hour: number): Light {
  if (hour >= 6 && hour < 11) return 'ochtend';
  return hour >= 11 && hour < 17 ? 'middag' : 'avond';
}

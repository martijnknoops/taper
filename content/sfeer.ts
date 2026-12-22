/**
 * Per mood photo (public/sfeer/), by file name without extension:
 * - `alt`: what is on the photo, one short sentence.
 *   TODO(Martijn): fill these in, e.g. "Poster van 50 × 70 cm in een zwarte lijst boven een zetel". Only you know
 *   what is on the photo, so they are not filled in for you. While a text starts with "TODO", the photo is shown
 *   without a description (alt=""). The open TODOs are listed in docs/lancering.md ("In te vullen door Martijn").
 * - `aiGegenereerd`: true = made with AI. The site then shows the visible caption "Impressie, gemaakt met AI" under the
 *   photo (AI Act art. 50(4), see docs/beslissingen.md, 2026-12-15). Only set it to false for a real photo.
 *
 * `npm run sfeer` adds a line for every new photo, with a TODO alt text and `aiGegenereerd: true` (to be safe, until
 * Martijn says it is a real photo).
 */
export interface SfeerInfo {
  alt: string;
  aiGegenereerd: boolean;
}

export const SFEER: Record<string, SfeerInfo> = {
  // sfeer:start (npm run sfeer adds new photos above the end marker)
  // The six photos of 15 December 2026 were made with AI in Canva (five say so in their metadata; vesten-brugge too,
  // until Martijn says otherwise).
  'zone2-1-de-muur': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },
  'zone2-2-koppenberg': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },
  'zone2-3-oude-kwaremont': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },
  'zone2-4-scheldekaaien': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },
  'zone2-5-vesten-brugge': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },
  'zone2-6-watersportbaan': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },
  // sfeer:end
};

/**
 * Homepage, block under the intro: these two mood photos left and right of the example poster (phase 13). Names from
 * the list above (any place). Change them here to show other photos; if one of them does not exist, the homepage shows
 * only the poster.
 */
export const HOME_MIX: readonly [string, string] = ['zone2-1-de-muur', 'zone2-6-watersportbaan'];

/**
 * Alt texts of the mood photos (public/sfeer/), one per photo, by file name without extension.
 *
 * TODO(Martijn): describe per photo in one short sentence what is on it, e.g. "Poster van 50 × 70 cm in een zwarte
 * lijst boven een zetel". Only you know what is on the photo, so these are not filled in for you. `npm run sfeer` adds
 * a TODO line here for every new photo; while a text starts with "TODO", the photo is shown without a description
 * (alt=""). The open TODOs are listed in docs/lancering.md ("In te vullen door Martijn").
 */
export const SFEER_ALT: Record<string, string> = {
  // sfeer:alt-start (npm run sfeer adds new photos above the end marker)
  'zone2-1-de-muur': 'TODO(Martijn): beschrijf wat er op deze foto staat',
  'zone2-2-koppenberg': 'TODO(Martijn): beschrijf wat er op deze foto staat',
  'zone2-3-oude-kwaremont': 'TODO(Martijn): beschrijf wat er op deze foto staat',
  'zone2-4-scheldekaaien': 'TODO(Martijn): beschrijf wat er op deze foto staat',
  'zone2-5-vesten-brugge': 'TODO(Martijn): beschrijf wat er op deze foto staat',
  'zone2-6-watersportbaan': 'TODO(Martijn): beschrijf wat er op deze foto staat',
  // sfeer:alt-end
};

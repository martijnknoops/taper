import fs from 'node:fs';
import path from 'node:path';
import manifest from '@/content/sfeer-beelden.json';
import { SFEER } from '@/content/sfeer';

/**
 * Mood photos (posters on a wall), phase 13. Martijn puts the originals in public/sfeer/origineel/ (not in Git) and
 * runs `npm run sfeer`: scripts/sfeer-verwerken.ts writes WebP and AVIF files without metadata to public/sfeer/ and
 * lists them in content/sfeer-beelden.json. The pages read that list: no photos = the blocks are not shown at all.
 * Where a photo goes follows from its file name: home-…, zone2-… or formaten-… (public/sfeer/README.md).
 */
export const PLACES = ['home', 'zone2', 'formaten'] as const;
export type SfeerPlace = (typeof PLACES)[number];

/** How many photos each place shows at most. */
export const MAX_PER_PLACE: Record<SfeerPlace, number> = { home: 1, zone2: 6, formaten: 1 };

export interface SfeerImage {
  /** File name without extension, e.g. "home-woonkamer". */
  name: string;
  place: SfeerPlace;
  width: number;
  height: number;
  /** Widths that exist as files: `${base}/${name}-${w}.webp` and `.avif`. */
  widths: number[];
}

export interface SfeerManifest {
  /** URL folder of the files, e.g. "/sfeer". */
  base: string;
  images: SfeerImage[];
}

/** Place from the file name prefix; null = not one of the known places (the script skips it). */
export function placeFromName(name: string): SfeerPlace | null {
  const prefix = name.split('-')[0]!.toLowerCase();
  return (PLACES as readonly string[]).includes(prefix) ? (prefix as SfeerPlace) : null;
}

/**
 * Test hook for the browser tests only: with TAPER_SFEER_VOORBEELD=1 (never in a production build) the pages use
 * generated example photos from public/sfeer/voorbeeld/ (made by scripts/e2e-prepare.ts, not in Git).
 */
function activeManifest(): SfeerManifest {
  if (process.env.TAPER_SFEER_VOORBEELD === '1' && process.env.NODE_ENV !== 'production') {
    const file = path.join(process.cwd(), 'public/sfeer/voorbeeld/manifest.json');
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as SfeerManifest;
  }
  return manifest as SfeerManifest;
}

export function sfeerManifest(): SfeerManifest {
  return activeManifest();
}

/** Caption under every photo made with AI (AI Act art. 50(4); docs/beslissingen.md). */
export const AI_CAPTION = 'Impressie, gemaakt met AI';

export type ShownSfeerImage = SfeerImage & { base: string; alt: string; aiGegenereerd: boolean };

/** The photos for one place, in file name order, at most MAX_PER_PLACE. */

export function sfeerImages(place: SfeerPlace, m: SfeerManifest = activeManifest()): ShownSfeerImage[] {
  return m.images
    .filter((i) => i.place === place)
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, MAX_PER_PLACE[place])
    .map((i) => ({ ...i, base: m.base, alt: altText(i.name), aiGegenereerd: isAiGenerated(i.name) }));
}

/** Alt text from content/sfeer.ts. While it is still a TODO the photo counts as decorative (alt=""). */
export function altText(name: string): string {
  const alt = SFEER[name]?.alt.trim() ?? '';
  return alt.startsWith('TODO') ? '' : alt;
}

/** Made with AI? A photo without a line in content/sfeer.ts counts as AI-made: better a caption too many than one too few. */
export function isAiGenerated(name: string): boolean {
  return SFEER[name]?.aiGegenereerd ?? true;
}

/** File for a requested width: the smallest generated width that is at least as wide, else the widest. */
export function fileForWidth(image: Pick<SfeerImage, 'name' | 'widths'> & { base: string }, width: number, ext: 'webp' | 'avif'): string {
  const sorted = [...image.widths].sort((a, b) => a - b);
  const w = sorted.find((x) => x >= width) ?? sorted[sorted.length - 1]!;
  return `${image.base}/${image.name}-${w}.${ext}`;
}

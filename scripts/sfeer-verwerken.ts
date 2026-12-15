/**
 * Mood photos: originals → WebP and AVIF in a few widths, WITHOUT metadata (no EXIF, no GPS location, no camera data).
 *
 *   npm run sfeer
 *
 * Reads every JPEG/PNG/WebP/TIFF/HEIC in public/sfeer/origineel/ (that folder is not in Git), writes
 * public/sfeer/<name>-<width>.webp and .avif, and the list content/sfeer-beelden.json that the pages read.
 * The place follows from the file name: home-…, zone2-… or formaten-… (see public/sfeer/README.md); other names
 * are skipped with a message. New photos get a TODO alt text in content/sfeer.ts.
 *
 * sharp drops all metadata unless asked to keep it; `.rotate()` first applies the EXIF orientation to the pixels,
 * so photos taken upright stay upright after the EXIF is gone.
 * Docs: https://sharp.pixelplumbing.com/api-output#keepmetadata , https://sharp.pixelplumbing.com/api-operation#rotate
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { placeFromName, type SfeerImage, type SfeerManifest } from '../lib/sfeer';

/** Widths that are written (never wider than the original). */
export const WIDTHS = [640, 1080, 1600, 2048] as const;
/** Originals narrower than this give a warning: they look soft on a large screen. */
export const MIN_WIDTH = 2000;
const INPUT = /\.(jpe?g|png|webp|tiff?|heic|heif)$/i;

export interface ProcessResult {
  manifest: SfeerManifest;
  skipped: string[];
  warnings: string[];
}

/** Lowercase, a–z 0–9 and dashes only: safe in a URL. */
export function cleanName(file: string): string {
  return path
    .parse(file)
    .name.normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function processSfeer({ inDir, outDir, base }: { inDir: string; outDir: string; base: string }): Promise<ProcessResult> {
  fs.mkdirSync(outDir, { recursive: true });
  // Remove what an earlier run wrote, so a deleted original also disappears from the site.
  for (const f of fs.readdirSync(outDir)) if (/\.(webp|avif)$/.test(f)) fs.rmSync(path.join(outDir, f));
  const files = fs.existsSync(inDir) ? fs.readdirSync(inDir).filter((f) => INPUT.test(f)).sort() : [];
  const images: SfeerImage[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  for (const file of files) {
    const name = cleanName(file);
    const place = placeFromName(name);
    if (!place) {
      skipped.push(`${file}: de naam begint niet met home-, zone2- of formaten-`);
      continue;
    }
    if (images.some((i) => i.name === name)) {
      skipped.push(`${file}: er is al een foto met de naam ${name}`);
      continue;
    }
    // Upright pixels, no metadata. Everything below starts from this buffer.
    const upright = await sharp(path.join(inDir, file)).rotate().toBuffer({ resolveWithObject: true });
    const { width, height } = upright.info;
    if (width < MIN_WIDTH) warnings.push(`${file}: ${width} px breed, minder dan ${MIN_WIDTH} px`);
    const widths = [...new Set(WIDTHS.map((w) => Math.min(w, width)))];
    for (const w of widths) {
      const resized = sharp(upright.data).resize({ width: w, withoutEnlargement: true });
      await resized.clone().webp({ quality: 80 }).toFile(path.join(outDir, `${name}-${w}.webp`));
      await resized.clone().avif({ quality: 55 }).toFile(path.join(outDir, `${name}-${w}.avif`));
    }
    images.push({ name, place, width, height, widths });
  }
  return { manifest: { base, images }, skipped, warnings };
}

/**
 * Adds a line to content/sfeer.ts for every photo that has none yet: TODO alt text and aiGegenereerd true (to be safe,
 * until Martijn says it is a real photo). Returns the names added.
 */
export function addMissingAlts(altFile: string, names: string[]): string[] {
  const src = fs.readFileSync(altFile, 'utf8');
  const missing = names.filter((n) => !src.includes(`'${n}':`));
  if (!missing.length) return [];
  const marker = '  // sfeer:end';
  if (!src.includes(marker)) throw new Error(`Markering "${marker.trim()}" niet gevonden in ${altFile}`);
  const lines = missing.map((n) => `  '${n}': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },\n`).join('');
  fs.writeFileSync(altFile, src.replace(marker, `${lines}${marker}`));
  return missing;
}

async function main() {
  const root = process.cwd();
  const result = await processSfeer({ inDir: path.join(root, 'public/sfeer/origineel'), outDir: path.join(root, 'public/sfeer'), base: '/sfeer' });
  fs.writeFileSync(path.join(root, 'content/sfeer-beelden.json'), `${JSON.stringify(result.manifest, null, 2)}\n`);
  const added = addMissingAlts(path.join(root, 'content/sfeer.ts'), result.manifest.images.map((i) => i.name));
  for (const i of result.manifest.images) console.log(`✓ ${i.name} (${i.place}, ${i.width} × ${i.height}, breedtes ${i.widths.join(', ')})`);
  for (const s of result.skipped) console.log(`✗ overgeslagen: ${s}`);
  for (const w of result.warnings) console.log(`! ${w}`);
  if (added.length)
    console.log(`\nVul in content/sfeer.ts de beschrijving (alt) in voor: ${added.join(', ')}. Echte foto? Zet dan aiGegenereerd op false.`);
  if (!result.manifest.images.length) console.log('Geen foto\'s gevonden in public/sfeer/origineel/: de sfeerblokken blijven verborgen.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

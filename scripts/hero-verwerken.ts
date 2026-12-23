/**
 * The three photos of the homepage scene: originals → AVIF and WebP in a few widths, WITHOUT metadata.
 *
 *   npm run hero
 *
 * Reads public/hero/origineel/hero-{ochtend,middag,avond}.jpg (not in Git), writes public/hero/<name>-<width>.avif/.webp.
 * Separate from scripts/sfeer-verwerken.ts: that one builds the list of mood photos, with other widths and places.
 * Higher quality than there: the originals are small and the crop on a phone enlarges them. sharp drops all metadata unless asked to keep it.
 * Docs: https://sharp.pixelplumbing.com/api-output#keepmetadata
 */
import path from 'node:path';
import sharp from 'sharp';
import { HERO_PHOTO, HERO_WIDTHS, LIGHTS } from '../lib/hero-photo';

async function main() {
  const dir = path.join(process.cwd(), 'public/hero');
  for (const light of LIGHTS) {
    const original = path.join(dir, 'origineel', `hero-${light}.jpg`);
    const { width, height } = await sharp(original).metadata();
    // The place of the frame is measured in these pixels (lib/hero-photo.ts).
    if (width !== HERO_PHOTO.width || height !== HERO_PHOTO.height) throw new Error(`${original}: ${width} × ${height} px, verwacht ${HERO_PHOTO.width} × ${HERO_PHOTO.height}`);
    for (const w of HERO_WIDTHS) {
      const resized = sharp(original).resize({ width: w, withoutEnlargement: true });
      await resized.clone().webp({ quality: 88 }).toFile(path.join(dir, `hero-${light}-${w}.webp`));
      await resized.clone().avif({ quality: 70 }).toFile(path.join(dir, `hero-${light}-${w}.avif`));
    }
    console.log(`✓ hero-${light} (${HERO_WIDTHS.join(', ')})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

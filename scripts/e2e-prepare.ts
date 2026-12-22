/**
 * Fresh local data for the end-to-end tests: empties .data/e2e (or .data/e2e-tracking, .data/e2e-printumo), migrates and seeds.
 * With TAPER_SFEER_VOORBEELD=1 it also makes example mood photos (plain colour areas, clearly not real photos) in
 * public/sfeer/voorbeeld/ (not in Git), through the same script that processes Martijn's photos (phase 13).
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { closeDb } from '@/db/client';
import { env } from '@/lib/env';
import { saveSetting } from '@/lib/settings/service';
import { seed } from './seed';
import { processSfeer } from './sfeer-verwerken';

async function exampleMoodPhotos() {
  const src = path.join('.data', 'e2e-sfeer-origineel');
  const out = path.join('public', 'sfeer', 'voorbeeld');
  fs.rmSync(src, { recursive: true, force: true });
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(src, { recursive: true });
  const photos: [string, number, number, string][] = [
    ['home-voorbeeld', 2400, 1350, '#d9d2c5'],
    ['zone2-voorbeeld-1', 2000, 2500, '#c9b79c'],
    ['zone2-voorbeeld-2', 2400, 1600, '#b8c4c9'],
    ['zone2-voorbeeld-3', 2000, 2500, '#e6dccb'],
    ['formaten-voorbeeld', 2400, 1600, '#cfc8bb'],
  ];
  for (const [name, width, height, background] of photos)
    // With EXIF (incl. a camera field), so the tests can check it is gone after processing.
    await sharp({ create: { width, height, channels: 3, background } })
      .withExif({ IFD0: { Make: 'Voorbeeldcamera', Copyright: 'voorbeeld' } })
      .jpeg()
      .toFile(path.join(src, `${name}.jpg`));
  const { manifest } = await processSfeer({ inDir: src, outDir: out, base: '/sfeer/voorbeeld' });
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
}

async function main() {
  const dir = env().dataDir;
  if (!['e2e', 'e2e-tracking', 'e2e-printumo'].some((d) => dir.endsWith(path.join('.data', d))))
    throw new Error('e2e-prepare draait alleen op .data/e2e, .data/e2e-tracking of .data/e2e-printumo');
  fs.rmSync(dir, { recursive: true, force: true });
  await seed();
  // TEST values, only so the tests can buy a gift card. The real minimum and maximum are Martijn's choice in /beheer.
  const gift = await saveSetting('cadeaubon', { minCents: 1000, maxCents: 20000, validMonths: 24 }, 'e2e');
  if (!gift.ok) throw new Error('Testinstelling voor de cadeaubon geweigerd');
  await closeDb();
  if (process.env.TAPER_SFEER_VOORBEELD === '1') await exampleMoodPhotos();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});

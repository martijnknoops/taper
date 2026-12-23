/**
 * Fonts for the browser: every TTF in public/fonts/ → a smaller WOFF2 in public/fonts/web/, with only the characters of
 * lib/web-fonts.ts. The shapes, widths and kerning do not change, and the TTF files (used for print) are only read.
 * Run after changing a font or lib/poster/metrics.json:
 *
 *   npm run fonts
 *
 * Docs: https://github.com/papandreou/subset-font (keeps all layout features by default)
 */
import fs from 'node:fs';
import path from 'node:path';
import subsetFont from 'subset-font';
import { webFontCharacters } from '../lib/web-fonts';

async function main() {
  const inDir = path.join(process.cwd(), 'public/fonts');
  const outDir = path.join(inDir, 'web');
  fs.mkdirSync(outDir, { recursive: true });
  const text = webFontCharacters();
  for (const file of fs.readdirSync(inDir).filter((f) => f.endsWith('.ttf')).sort()) {
    const ttf = fs.readFileSync(path.join(inDir, file));
    const woff2 = await subsetFont(ttf, text, { targetFormat: 'woff2' });
    fs.writeFileSync(path.join(outDir, file.replace(/\.ttf$/, '.woff2')), woff2);
    console.log(`✓ ${file}: ${Math.round(ttf.length / 1024)} kB → ${Math.round(woff2.length / 1024)} kB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * Generates lib/poster/metrics.json: advance widths (per 1000 units of font size) for the poster fonts.
 * The poster layout uses these to wrap text identically in the browser preview and the print PDF.
 * Run after changing fonts: npx tsx scripts/build-font-metrics.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import * as fontkit from 'fontkit';

export const FONT_FILES = {
  archivo800: 'ArchivoCondensed-800.ttf',
  archivo700: 'ArchivoCondensed-700.ttf',
  fraunces700: 'Fraunces-700.ttf',
  fraunces600i: 'Fraunces-600-italic.ttf',
  grotesk700: 'SpaceGrotesk-700.ttf',
  grotesk500: 'SpaceGrotesk-500.ttf',
  inter400: 'Inter-400.ttf',
  inter700: 'Inter-700.ttf',
  montserrat700: 'Montserrat-700.ttf',
} as const;

const chars: string[] = [];
for (let c = 32; c < 0x17f; c++) chars.push(String.fromCharCode(c));
chars.push(...'€‘’“”–—…•·×'.split(''));
// Everything else that ALL poster fonts have. What is not in the list cannot be printed (lib/poster/text.ts).
const customerFonts = Object.entries(FONT_FILES)
  .filter(([key]) => key !== 'montserrat700')
  .map(([, file]) => new Set((fontkit.openSync(path.join('public/fonts', file)) as fontkit.Font).characterSet));
for (const c of [...customerFonts[0]!].sort((a, b) => a - b)) {
  const ch = String.fromCodePoint(c);
  if (c >= 0x17f && !chars.includes(ch) && !/[\p{M}\p{C}]/u.test(ch) && customerFonts.every((f) => f.has(c))) chars.push(ch);
}

const out: Record<string, { widths: Record<string, number>; fallback: number }> = {};
for (const [key, file] of Object.entries(FONT_FILES)) {
  const font = fontkit.openSync(path.join('public/fonts', file)) as fontkit.Font;
  const scale = 1000 / font.unitsPerEm;
  const widths: Record<string, number> = {};
  for (const ch of chars) {
    const run = font.layout(ch);
    const w = run.glyphs[0] && run.glyphs[0].id !== 0 ? Math.round(run.advanceWidth * scale) : 0;
    if (w) widths[ch] = w;
  }
  out[key] = { widths, fallback: widths['n'] ?? 550 };
}
fs.writeFileSync('lib/poster/metrics.json', JSON.stringify(out));
console.log('lib/poster/metrics.json geschreven');

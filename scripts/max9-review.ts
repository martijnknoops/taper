/**
 * Review pictures for the maximum of 9 routes on one poster (assignment 21 December 2026), in docs/review/max-9/ (not in Git).
 * Local only: no network, no keys. The nine stages are invented (tests/fixtures/etappe-1.gpx … etappe-9.gpx).
 *   npx tsx scripts/max9-review.ts
 * - raster-*.png and kaart-*.png: grid ("one map per stage") and one map, both formats, portrait and landscape,
 *   with and without elevation profile. A red frame = does not fit, cannot be ordered.
 * - stijlen-*.png: all six styles, so the nine colours can be checked on light and dark paper.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { shortenedNotices } from '@/lib/poster/fit';
import { posterSizeMm, renderPoster, type PosterLayout } from '@/lib/poster/render';
import { POSTER_STYLES, type MultiLayout, type Orientation, type PosterConfig } from '@/lib/poster/types';
import { FORMATS, type Format } from '@/lib/pricing';
import { STAGES_9, multiConfig } from '../tests/unit/fixtures';
import playwrightConfig from '../playwright.config';

const OUT = path.join(process.cwd(), 'docs', 'review', 'max-9');

/** The poster fonts as data URLs, from the same @font-face rules as the site (as in scripts/poster-review.ts). */
function fontCss(): string {
  const css = fs.readFileSync('app/globals.css', 'utf8');
  return [...css.matchAll(/@font-face \{ font-family: 'TP[^}]*\}/g)]
    .map((m) => m[0].replace(/url\('(\/fonts\/[^']+)'\)/, (_, f: string) => `url(data:font/ttf;base64,${fs.readFileSync(path.join('public', f)).toString('base64')})`))
    .join('\n');
}

interface Cell {
  svg: string;
  layout: PosterLayout;
  caption: string;
}

const state = (l: PosterLayout) => (l.overflow ? 'PAST NIET, bestellen geblokkeerd' : shortenedNotices(l).join(' ') || 'Niets ingekort.');

async function sheet(page: Page, file: string, title: string, cells: Cell[], columns: number, width: number) {
  const html = `<!doctype html><meta charset="utf-8"><style>${fontCss()}
    body{margin:0;padding:28px;background:#d9d7d0;font:15px 'TP Inter',sans-serif;color:#16213a;width:max-content}
    h1{font-size:24px;margin:0 0 20px}.g{display:grid;grid-template-columns:repeat(${columns},${width}px);gap:24px 20px;align-items:start}
    .p{box-shadow:0 4px 14px #0003}.p svg{display:block;width:100%;height:auto}.x .p{outline:5px solid #d11a2a}
    p{margin:8px 0 0;line-height:1.35}b{display:block}</style>
    <h1>${title}</h1><div class="g">${cells.map((c) => `<div class="${c.layout.overflow ? 'x' : ''}"><div class="p">${c.svg}</div><p><b>${c.caption}</b>${state(c.layout)}</p></div>`).join('')}</div>`;
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
}

const draw = (config: PosterConfig, format: Format) => renderPoster(config, posterSizeMm(FORMATS[format], config.orientation ?? 'staand'));

async function main() {
  const browser = await chromium.launch(playwrightConfig.use?.launchOptions);
  const page = await browser.newPage({ viewport: { width: 2000, height: 400 } });
  const texts = { title: 'Negen dagen door de woestijn', sub: 'April 2026 · verzonnen etappes', name: 'Testloper', msg: 'Elke meter verdiend.' };

  for (const layout of ['raster', 'kaart'] as const satisfies readonly MultiLayout[])
    for (const orientation of ['staand', 'liggend'] as const satisfies readonly Orientation[]) {
      const base = await multiConfig(STAGES_9, 'etappes', { layout, orientation });
      const cells: Cell[] = [];
      for (const format of ['30x40', '50x70'] as const)
        for (const [style, profile] of [['basis', false], ['basis', true], ['nachtrit', true]] as const) {
          const config: PosterConfig = { ...base, options: { ...base.options, style, profile }, texts: { ...base.texts, ...texts } };
          cells.push({ ...draw(config, format), caption: `${format}, ${style}, hoogteprofiel ${profile ? 'aan' : 'uit'}` });
        }
      const name = layout === 'raster' ? 'één kaartje per etappe' : 'één kaart, etappes na elkaar';
      await sheet(page, path.join(OUT, `${layout}-${orientation}.png`), `9 etappes, ${name}, ${orientation} (verhaal en boodschap aan)`, cells, 3, orientation === 'staand' ? 420 : 560);
      for (const c of cells) console.log(`${layout} ${orientation} ${c.caption}: ${state(c.layout)}`);
    }

  for (const layout of ['raster', 'kaart'] as const) {
    const base = await multiConfig(STAGES_9, 'etappes', { layout });
    // A one-line title: this sheet is about the colours (the long title is in the sheets above).
    const short = { ...texts, title: 'Woestijntocht' };
    const cells = POSTER_STYLES.map((style) => ({ ...draw({ ...base, options: { ...base.options, style }, texts: { ...base.texts, ...short } }, '30x40'), caption: style }));
    await sheet(page, path.join(OUT, `stijlen-${layout}.png`), `9 kleuren in alle zes stijlen (${layout}, 30 x 40 staand, titel op één regel)`, cells, 6, 340);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

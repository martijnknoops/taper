/**
 * Review pictures of the poster for Martijn (phase 17), in docs/review/fase-17/ (not in Git). Local only: no network, no keys.
 *   npx tsx scripts/poster-review.ts
 * - vergelijking-*.png: the same tall marathon with four values of MIN_MAP_SHARE next to each other;
 * - combinaties/*.png: every combination of tests/unit/poster-combinations.ts. A red frame = does not fit, cannot be ordered.
 * The route is invented (tests/unit/marathon.ts), not the real course of a race.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { shortenedNotices, fitProblem } from '@/lib/poster/fit';
import { MIN_MAP_SHARE, posterSizeMm, renderPoster, type PosterLayout } from '@/lib/poster/render';
import type { PosterConfig } from '@/lib/poster/types';
import { FORMATS, type Format } from '@/lib/pricing';
import { FONTS, MESSAGES, ROUTES, TITLES, combinations } from '../tests/unit/poster-combinations';
import { tallMarathon } from '../tests/unit/marathon';
import playwrightConfig from '../playwright.config';

const OUT = path.join(process.cwd(), 'docs', 'review', 'fase-17');

/** The poster fonts as data URLs, from the same @font-face rules as the site. */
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

const draw = (config: PosterConfig, format: Format, minMapShare?: number) =>
  renderPoster(config, { ...posterSizeMm(FORMATS[format], config.orientation ?? 'staand'), minMapShare });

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

async function main() {
  const browser = await chromium.launch(playwrightConfig.use?.launchOptions);
  const page = await browser.newPage({ viewport: { width: 2000, height: 400 } });

  const base = tallMarathon();
  const texts = { ...base.texts, title: 'Marathon Duisburg 2025', sub: 'Zondag 18 mei 2025 · Duisburg', name: '', msg: 'Elke meter verdiend.' };
  const shares = [0.4, 0.45, 0.5, 0.55];
  for (const format of ['30x40', '50x70'] as const)
    for (const [name, label, options] of [
      ['standaard', 'verhaal en boodschap aan', {}],
      ['met-profiel', 'verhaal, boodschap en hoogteprofiel aan', { profile: true, kms: true }],
    ] as const) {
      const config: PosterConfig = { ...base, options: { ...base.options, style: 'bospad', ...options }, texts };
      const cells = shares.map((s) => ({ ...draw(config, format, s), caption: `Minstens ${Math.round(s * 100)} %` }));
      for (const c of cells) c.caption += ` (kaart is nu ${Math.round((100 * c.layout.mapHeight) / c.layout.height)} %)`;
      await sheet(page, path.join(OUT, `vergelijking-${format}-${name}.png`), `${format} cm staand, ${label}`, cells, 4, 480);
    }

  // The longest title (40 characters) in the two wide fonts; a title of 3 lines or more may get smaller, to 75 % at least.
  for (const orientation of ['staand', 'liggend'] as const) {
    const cells = (['klassiek', 'strak'] as const).flatMap((font) =>
      (['30x40', '50x70'] as const).flatMap((format) =>
        (
          [
            ['', '', 'zonder boodschap'],
            ['', 'Elke meter verdiend.', 'met boodschap'],
            ['Testloper', 'Elke meter verdiend.', 'met naam en boodschap'],
          ] as const
        ).map(([name, msg, label]) => {
          const config: PosterConfig = { ...base, orientation, options: { ...base.options, font }, texts: { ...texts, title: TITLES.lang, name, msg } };
          const r = draw(config, format);
          const size = Number(r.svg.match(/font-size="([\d.]+)"[^>]*letter-spacing="-1"/)![1]);
          const normal = (font === 'strak' ? 90 : 100) * (orientation === 'liggend' ? 0.8 : 1);
          return { ...r, caption: `${font}, ${format}, ${label}: titel op ${Math.round((100 * size) / normal)} %, ${r.layout.lines.title} regels` };
        }),
      ),
    );
    await sheet(page, path.join(OUT, `lange-titel-${orientation}.png`), `Titel van 40 tekens, ${orientation}`, cells, orientation === 'staand' ? 6 : 3, orientation === 'staand' ? 320 : 560);
    for (const c of cells) console.log(`${orientation} ${c.caption}. ${state(c.layout)}`);
  }

  const all = await combinations();
  // How often does each value shorten or block something? Only portrait: landscape does not use the value.
  console.log('Staand, combinaties uit de test (x 2: met en zonder hoogteprofiel):');
  console.table(
    shares.map((s) => {
      const portrait = all.filter((c) => c.orientation === 'staand').flatMap((c) => [false, true].map((profile) => ({ ...c, config: { ...c.config, options: { ...c.config.options, profile } } })));
      const ls = portrait.map((c) => ({ c, l: draw(c.config, c.format, s).layout }));
      const withStory = ls.filter(({ c }) => c.story);
      const count = (f: (l: PosterLayout) => boolean, list = ls) => `${list.filter(({ l }) => f(l)).length} / ${list.length}`;
      return {
        minimum: `${Math.round(s * 100)} %`,
        'verhaal volledig': count((l) => !l.overflow && l.shortened.story === 'nee', withStory),
        'verhaal ingekort': count((l) => !l.overflow && l.shortened.story === 'ingekort', withStory),
        'verhaal weg': count((l) => !l.overflow && l.shortened.story === 'weg', withStory),
        'legende kleiner': count((l) => !l.overflow && l.shortened.legend),
        geblokkeerd: count((l) => l.overflow),
      };
    }),
  );

  for (const route of ROUTES)
    for (const orientation of ['staand', 'liggend'] as const)
      for (const format of ['30x40', '50x70'] as const) {
        const list = all.filter((c) => c.route === route && c.orientation === orientation && c.format === format);
        const cells = list.map((c) => ({ ...draw(c.config, c.format), caption: `${c.font}, titel ${c.title}, verhaal ${c.story ? 'aan' : 'uit'}, boodschap ${c.msg}` }));
        await sheet(page, path.join(OUT, 'combinaties', `${route}-${orientation}-${format}.png`), `${route}, ${orientation}, ${format} cm (kaart bij staand minstens ${Math.round(MIN_MAP_SHARE * 100)} %)`, cells, 2 * MESSAGES.length, orientation === 'staand' ? 300 : 400);
      }
  const blocked = all.filter((c) => fitProblem(draw(c.config, c.format).layout));
  console.log(`Combinaties: ${all.length} (${FONTS.length} lettertypes). Geblokkeerd bij ${MIN_MAP_SHARE}: ${blocked.length}`);
  for (const c of blocked) console.log(`- ${c.id}`);
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

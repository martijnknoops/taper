import fs from 'node:fs';
import path from 'node:path';
import * as fontkit from 'fontkit';
import { describe, expect, it } from 'vitest';
import metrics from '@/lib/poster/metrics.json';
import { PRELOADED_FONTS, webFontCharacters, webFontUrl } from '@/lib/web-fonts';

/** The small web fonts must look exactly like the full TTF files that go into the print PDF. */
const DIR = 'public/fonts';
const names = fs.readdirSync(DIR).filter((f) => f.endsWith('.ttf')).map((f) => f.replace('.ttf', ''));
const open = (file: string) => fontkit.openSync(path.join(DIR, file)) as fontkit.Font;
const SAMPLES = ['Halve marathon AVATAR Tôkyo', '1:47:39 · 21,1 km', 'Ghent–Wevelgem “Été” €\u00a039', 'Łódź Žilina Győr fi ffl Type W. Yp', 'Zwaarste km: km 16, 5:32/km'];

describe('weblettertypes', () => {
  it('bevat Latin, Latin-1, Latin Extended-A, €, aanhalingstekens, streepjes en alles wat gedrukt kan worden', () => {
    const chars = new Set(webFontCharacters());
    for (let c = 0x20; c <= 0x17f; c++) if (c < 0x7f || c > 0x9f) expect(chars.has(String.fromCodePoint(c)), c.toString(16)).toBe(true);
    for (const c of '€‘’‚“”„‹›«»‐‑‒–—…') expect(chars.has(c), c).toBe(true);
    for (const m of Object.values(metrics)) for (const c of Object.keys(m.widths)) expect(chars.has(c), c).toBe(true);
  });

  it.each(names)('%s: elk teken dat het origineel heeft, met dezelfde breedte, spatiëring en regelhoogte', (name) => {
    const [ttf, web] = [open(`${name}.ttf`), open(`web/${name}.woff2`)];
    expect([web.unitsPerEm, web.ascent, web.descent, web.lineGap]).toEqual([ttf.unitsPerEm, ttf.ascent, ttf.descent, ttf.lineGap]);
    const wrong = [...webFontCharacters()].filter((ch) => {
      const c = ch.codePointAt(0)!;
      if (!ttf.hasGlyphForCodePoint(c)) return false;
      return !web.hasGlyphForCodePoint(c) || web.glyphForCodePoint(c).advanceWidth !== ttf.glyphForCodePoint(c).advanceWidth;
    });
    expect(wrong).toEqual([]);
    // Kerning and ligatures.
    for (const s of SAMPLES) expect(web.layout(s).positions.map((p) => p.xAdvance), s).toEqual(ttf.layout(s).positions.map((p) => p.xAdvance));
  });

  it('de CSS gebruikt alleen bestaande weblettertypes, en wat vooraf geladen wordt staat in de CSS', () => {
    const css = fs.readFileSync('app/globals.css', 'utf8');
    const urls = [...css.matchAll(/url\('(\/fonts\/[^']+)'\)/g)].map((m) => m[1]!);
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) {
      expect(u).toMatch(/^\/fonts\/web\/.+\.woff2$/);
      expect(fs.existsSync(path.join('public', u)), u).toBe(true);
    }
    for (const name of PRELOADED_FONTS) expect(urls).toContain(webFontUrl(name));
  });
});

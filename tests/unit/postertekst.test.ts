import path from 'node:path';
import * as fontkit from 'fontkit';
import { describe, expect, it } from 'vitest';
import { posterConfigSchema } from '@/lib/orders/validation';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { layoutFor } from '@/lib/poster/fit';
import { renderPosterSvg } from '@/lib/poster/render';
import { PRINTABLE, cleanPosterText, cleanTyped } from '@/lib/poster/text';
import { FONT_FILES, renderPosterPdf } from '@/lib/print/pdf';
import { renderPosterPng } from '@/lib/print/png';
import { parseGpx } from '@/lib/route/gpx';
import type { PosterConfig } from '@/lib/poster/types';

const RAW = 'De Warmste Week 🔥 loop in Oudsbergen';
const CLEAN = 'De Warmste Week loop in Oudsbergen';
const withEmoji = { title: RAW, sub: 'Gent 🇧🇪 · 2026', name: '👩‍🚀 Lotte', msg: 'Top 👍🏽!', story: 'Koud ❄️ maar mooi.\nKlaar ✅' };
const cleaned = { title: CLEAN, sub: 'Gent · 2026', name: 'Lotte', msg: 'Top!', story: 'Koud maar mooi.\nKlaar' };
const SIZE = { widthMm: 300, heightMm: 400 };

describe('postertekst opschonen', () => {
  it.each([
    [RAW, CLEAN],
    ['🔥  Dubbele   spaties 🔥 ', 'Dubbele spaties'],
    ['Gent🔥Brugge', 'Gent Brugge'],
    ['Klaar 🎉, eindelijk 🏁!', 'Klaar, eindelijk!'],
    ['👨‍👩‍👧‍👦 Samen 🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'Samen'],
    ['1️⃣0️⃣ km', '10 km'],
    ['🔥🔥', ''],
    // Other characters that not every font has.
    ['Gent → Brugge', 'Gent – Brugge'],
    ['Trail‑run', 'Trail-run'],
    ['‛Snel‟', '\'Snel"'],
    ['𝗥𝘂𝗻 ﬁnish', 'Run finish'],
    ['10⅓ km', '10 1⁄3 km'],
    ['Loop ★ 日本', 'Loop'],
    ['Zoe\u0308\u00a0en\u200b Bjo\u0308rn', 'Zoë en Björn'],
    ['kapot \ud83d', 'kapot'],
  ])('%j wordt %j', (raw, clean) => {
    expect(cleanPosterText(raw)).toBe(clean);
    expect(cleanPosterText(clean)).toBe(clean);
  });

  it('laat tekens staan die elk lettertype heeft', () => {
    const text = '‘a’ ‚b‛ “c” „d” «e» 27′ 19″ – — … • · × € ½ ° ñ ç ß ø ł ș ğ ẞ ế & <b> "q" \'s';
    expect(cleanPosterText(text)).toBe(text.replace('‛', "'"));
  });

  it('elk toegelaten teken zit echt in alle lettertypes voor klantteksten', () => {
    expect(PRINTABLE.size).toBeGreaterThan(400);
    for (const [key, file] of Object.entries(FONT_FILES)) {
      if (key === 'montserrat700') continue;
      const font = fontkit.openSync(path.join('public', 'fonts', file)) as fontkit.Font;
      expect([...PRINTABLE].filter((c) => !font.hasGlyphForCodePoint(c.codePointAt(0)!)), file).toEqual([]);
    }
  });

  it('laat spaties staan tijdens het typen en zegt wat er weg is', () => {
    expect(cleanTyped('Mijn ')).toEqual({ text: 'Mijn ', leftOut: null });
    expect(cleanTyped('Mijn 🔥')).toEqual({ text: 'Mijn ', leftOut: 'emoji' });
    expect(cleanTyped('Бег')).toEqual({ text: '', leftOut: 'tekens' });
    expect(cleanTyped('a → b').leftOut).toBeNull();
  });
});

describe('emoji komen nergens op de poster', () => {
  const gpx = (name: string) => parseGpx(`<gpx><trk><name>${name}</name></trk></gpx>`).name;

  it('GPX: de titel is schoon, ook met CDATA of een emoji als getal', () => {
    expect(gpx(RAW)).toBe(CLEAN);
    expect(gpx(`<![CDATA[ ${RAW} ]]>`)).toBe(CLEAN);
    expect(gpx('De Warmste  Week &#128293; loop in&#10;Oudsbergen &#x1F525;')).toBe(CLEAN);
    expect(gpx('Jan &amp; Lotte&#39;s loop')).toBe("Jan & Lotte's loop");
    expect(gpx('Kapot &#99999999;')).toBe('Kapot');
    expect(gpx('🔥')).toBe('');
  });

  it('bestelling: de server bewaart schone teksten', () => {
    const base = demoPosterConfig('half', {}, withEmoji);
    const config = { ...base, route: { ...base.route, demo: false } };
    expect(posterConfigSchema.parse(config).texts).toMatchObject(cleaned);
  });

  it('voorbeeld, PNG en PDF zijn dezelfde als met schone teksten', async () => {
    const dirty = demoPosterConfig('half', {}, withEmoji);
    const clean = demoPosterConfig('half', {}, cleaned);
    const title = { ...SIZE, title: 'test' };
    expect(renderPosterSvg(dirty, title)).toBe(renderPosterSvg(clean, title));
    expect(renderPosterSvg(dirty, title)).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(layoutFor(dirty, '30x40')).toEqual(layoutFor(clean, '30x40'));
    const [a, b] = [await renderPosterPng(dirty, '30x40', 'test'), await renderPosterPng(clean, '30x40', 'test')];
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    const pdf = Buffer.from((await renderPosterPdf(dirty, '30x40', 4, 'test')).bytes);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('namen van etappes: ook schoon, met een vaste naam als er niets overblijft', () => {
    const base = demoPosterConfig('half');
    const half = Math.floor(base.route.points.length / 2);
    const leg = (name: string, from: number, to: number) => ({ name, sport: 'lopen' as const, from, to, facts: base.facts, trimmedStartM: 0, trimmedEndM: 0 });
    const config: PosterConfig = {
      ...base,
      multi: { kind: 'etappes', layout: 'kaart', legs: [leg('Dag 1 🔥', 0, half), leg('🔥', half, base.route.points.length)], transitions: [] },
    };
    const svg = renderPosterSvg(config, SIZE);
    expect(svg).toContain('>Dag 1<');
    expect(svg).toContain('>Deel 2<');
  });
});

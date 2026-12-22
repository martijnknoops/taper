import { beforeAll, describe, expect, it } from 'vitest';
import { checkoutSchema } from '@/lib/orders/validation';
import { fitProblem, gridWouldFit, layoutFor, posterFitProblem, shortenedNotices } from '@/lib/poster/fit';
import { LEGEND_MIN_SIZE, MIN_MAP_SHARE, PROFILE_HEIGHT, PROFILE_MIN_HEIGHT, TITLE_MIN_SCALE, TITLE_SHRINK_FROM_LINES, posterSizeMm, renderPoster } from '@/lib/poster/render';
import { sentencePrefixes } from '@/lib/poster/sentences';
import { POSTER_STYLES, orientationOf, type PosterConfig } from '@/lib/poster/types';
import { FORMATS, type Format } from '@/lib/pricing';
import { STAGES, STAGES_9, TRIATHLON, multiConfig, singleConfig } from './fixtures';
import { tallMarathon } from './marathon';
import { combinations, type Combination } from './poster-combinations';
import { drawn } from './svg-bounds';

/** Phase 17: the poster always fits. */
const render = (c: PosterConfig, format: Format, minMapShare?: number) => renderPoster(c, { ...posterSizeMm(FORMATS[format], orientationOf(c)), minMapShare });
const orderable = (config: PosterConfig, format: Format) =>
  checkoutSchema.safeParse({
    design: { config, product: { format, paper: 'mat', frame: 'geen' } },
    email: 'test@voorbeeld.test',
    billing: { firstName: 'Test', lastName: 'Persoon', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
    isGift: false,
    acceptTerms: true,
  });
/** All text on the poster without the line breaks. */
const textOf = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join(' ');

/** Everything inside the poster, nothing in the footer zone, nothing from the texts over the map. Reads the SVG itself. */
function problems(c: PosterConfig, format: Format, minMapShare?: number): string[] {
  const { svg, layout: l } = render(c, format, minMapShare);
  const out: string[] = [];
  const { rest, foot } = drawn(svg);
  const e = 0.6; // rounding to 0.1 and the thickness of thin lines
  for (const b of [...rest, ...foot]) if (b.x0 < -e || b.y0 < -e || b.x1 > l.width + e || b.y1 > l.height + e) out.push(`buiten de poster: ${b.what}`);
  for (const b of rest) if (b.x1 > l.foot.x + e && b.x0 < l.foot.x + l.foot.w - e && b.y1 > l.foot.y + e && b.y0 < l.foot.y + l.foot.h - e) out.push(`in de voettekst: ${b.what}`);
  for (const b of foot) if (b.y0 < l.foot.y - e || b.x0 < l.foot.x - e) out.push(`voettekst buiten haar zone: ${b.what}`);
  for (const b of rest.filter((x) => x.what === 'marker'))
    if (b.x0 < l.map.x - e || b.x1 > l.map.x + l.map.w + e || b.y0 < l.map.y - e || b.y1 > l.map.y + l.map.h + e) out.push('marker buiten de kaart');
  // Grid labels are texts inside the map on purpose; a text half in the map is an overlap.
  for (const b of rest.filter((x) => x.what.startsWith('tekst'))) {
    const over = Math.min(b.y1, l.map.y + l.map.h) - Math.max(b.y0, l.map.y);
    if (b.x0 < l.map.x + l.map.w && b.x1 > l.map.x && over > 2 && over < b.y1 - b.y0 - 2) out.push(`${b.what} half over de kaart`);
  }
  return out;
}

describe('alle combinaties', () => {
  let all: Combination[] = [];
  beforeAll(async () => {
    all = await combinations();
  });

  it('zijn volledig: 2 formaten, 2 richtingen, 3 lettertypes, 3 routes, verhaal, boodschap en titel', () => {
    expect(all).toHaveLength(2 * 2 * 3 * 3 * 2 * 3 * 2);
    for (const c of all) expect(layoutFor(c.config, c.format).lines.msg, c.id).toBe(c.msg);
  });

  it('niets buiten de poster of in de voettekst, en niet passend = niet te bestellen', () => {
    for (const c of all)
      for (const profile of [false, true]) {
        const config = { ...c.config, options: { ...c.config.options, profile, kms: profile } };
        const { layout } = render(config, c.format);
        const id = `${c.id} profiel-${profile}`;
        expect(orderable(config, c.format).success, id).toBe(!layout.overflow);
        if (layout.overflow) continue;
        expect(problems(config, c.format), id).toEqual([]);
        if (c.orientation === 'staand') expect(layout.mapHeight / layout.height, id).toBeGreaterThanOrEqual(MIN_MAP_SHARE - 1e-6);
      }
  });

  it('titel, datum, naam en boodschap staan er altijd volledig op; nergens "…"', () => {
    for (const c of all) {
      const text = textOf(render(c.config, c.format).svg);
      for (const t of [c.config.texts.title, c.config.texts.sub, c.config.texts.name, c.config.texts.msg]) expect(text, c.id).toContain(t);
      expect(text, c.id).not.toContain('…');
    }
  });

  it('ook met de langst toegelaten teksten: ofwel past alles, ofwel is bestellen geblokkeerd', () => {
    let blocked = 0;
    for (const c of all.filter((x) => x.title === 'lang' && x.msg === 2)) {
      const texts = { ...c.config.texts, sub: 'Zondag 18 mei 2025 · Duisburg, langs de Rijn en door de oude binnenstad', name: 'Anna-Maria Vandenbroucke-Vanderstappen', msg: 'Voor iedereen die mee liep, riep, wachtte en reed. Volgend jaar opnieuw, en dan allemaal!' };
      const config = { ...c.config, texts: { ...texts, sub: texts.sub.slice(0, 70) }, options: { ...c.config.options, profile: true } };
      const l = layoutFor(config, c.format);
      if (l.overflow) blocked++;
      else expect(problems(config, c.format), c.id).toEqual([]);
      expect(fitProblem(l) === null, c.id).toBe(orderable(config, c.format).success);
    }
    expect(blocked).toBeGreaterThan(0);
  });
});

describe('volgorde van inkorten', () => {
  /** Landscape: the column has a fixed height, so every extra line of the message takes room from the rest. */
  const landscape = (msgLines: number): PosterConfig => {
    const b = tallMarathon();
    return { ...b, orientation: 'liggend', options: { ...b.options, profile: true }, texts: { ...b.texts, title: 'Marathon', sub: 'Zondag 18 mei 2025', msg: Array(msgLines).fill('Samen').join('\n') } };
  };

  it('eerst het verhaal, dan de legende, dan het hoogteprofiel, dan pas geblokkeerd', () => {
    const rank = { nee: 0, ingekort: 1, weg: 2 };
    const seen: number[] = [];
    for (let i = 0; i < 16; i++) {
      const l = layoutFor(landscape(i), '30x40');
      const { story, legend, profile, title } = l.shortened;
      expect(title).toBe(false); // one line: never smaller
      if (legend) expect(story).toBe('weg');
      if (profile) expect(legend).toBe(true);
      if (l.overflow) expect(profile).toBe(true);
      seen.push(l.overflow ? 5 : profile ? 4 : legend ? 3 : rank[story]);
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect([...new Set(seen)]).toEqual(expect.arrayContaining([2, 3, 4, 5]));
    expect(Math.min(...seen)).toBeLessThan(2);
  });

  it('de legende wordt nooit kleiner dan het minimum, het profiel nooit lager', () => {
    for (let i = 0; i < 16; i++) {
      const { svg } = render(landscape(i), '30x40');
      const size = Number(svg.match(/font-size="([\d.]+)"[^>]*>Start</)![1]);
      expect(size).toBeGreaterThanOrEqual(LEGEND_MIN_SIZE);
      const ys = svg.match(/<polygon points="([^"]+)"/)![1]!.split(' ').map((p) => Number(p.split(',')[1]));
      const height = (Math.max(...ys) - Math.min(...ys)) / 0.92;
      expect(height).toBeGreaterThanOrEqual(PROFILE_MIN_HEIGHT - 1);
      expect(height).toBeLessThanOrEqual(PROFILE_HEIGHT + 1);
    }
  });

  it('het verhaal op de poster is altijd het begin van het verhaal, tot het einde van een zin', () => {
    const story = 'Eerste zin met 42,2 km. Tweede zin, gemiddeld 5:25/km! Derde zin over de laatste rechte lijn. Vierde zin als slot.';
    const lengths = new Set<number>();
    for (let i = 0; i < 10; i++) {
      const c = landscape(i);
      const { svg, layout } = render({ ...c, texts: { ...c.texts, story } }, '30x40');
      const shown = [...svg.matchAll(/font-size="29"[^>]*>([^<]*)</g)].map((m) => m[1]).join(' ');
      expect(['', ...sentencePrefixes(story)]).toContain(shown);
      expect(layout.shortened.story).toBe(shown === story ? 'nee' : shown ? 'ingekort' : 'weg');
      lengths.add(shown.length);
    }
    expect(lengths.size).toBeGreaterThan(2);
  });
});

describe('lange titel', () => {
  const LONG = 'Marathon van Duisburg met Wim en de rest';
  const make = (font: 'klassiek' | 'strak', orientation: 'staand' | 'liggend', msg: string, title = LONG): PosterConfig => {
    const b = tallMarathon();
    return { ...b, orientation, options: { ...b.options, font, profile: true }, texts: { ...b.texts, title, sub: 'Zondag 18 mei 2025', msg } };
  };
  const titleSize = (svg: string) => Number(svg.match(/font-size="([\d.]+)"[^>]*letter-spacing="-1"/)![1]); // only the title has this spacing
  const normal = (font: 'klassiek' | 'strak', o: 'staand' | 'liggend') => (font === 'strak' ? 90 : 100) * (o === 'liggend' ? 0.8 : 1);

  it('wordt pas kleiner als laatste stap, vanaf 3 regels, nooit onder 75 %', () => {
    let smaller = 0;
    for (const font of ['klassiek', 'strak'] as const)
      for (const o of ['staand', 'liggend'] as const)
        for (const format of ['30x40', '50x70'] as const)
          for (let i = 0; i < 12; i++) {
            const c = make(font, o, Array(i).fill('Samen').join('\n'));
            const { svg, layout: l } = render(c, format);
            const lines = layoutFor({ ...c, texts: { ...c.texts, msg: '' }, options: { ...c.options, marks: false, profile: false, showStory: false } }, format).lines.title;
            const size = titleSize(svg);
            expect(size).toBeGreaterThanOrEqual(normal(font, o) * TITLE_MIN_SCALE - 0.05);
            expect(textOf(svg)).toContain(LONG);
            if (!l.shortened.title) expect(size).toBeCloseTo(normal(font, o), 1);
            else {
              smaller++;
              expect(lines).toBeGreaterThanOrEqual(TITLE_SHRINK_FROM_LINES);
              expect(l.shortened).toMatchObject({ story: 'weg', legend: true, profile: true });
            }
            if (l.overflow && lines >= TITLE_SHRINK_FROM_LINES) expect(size).toBeCloseTo(normal(font, o) * TITLE_MIN_SCALE, 1);
            if (!l.overflow) expect(problems(c, format)).toEqual([]);
          }
    expect(smaller).toBeGreaterThan(0);
  });

  it('een titel van 40 tekens in Klassiek en Strak is te bestellen, met naam en boodschap', () => {
    for (const [font, o] of [['klassiek', 'staand'], ['klassiek', 'liggend'], ['strak', 'staand'], ['strak', 'liggend']] as const) {
      const c = make(font, o, 'Elke meter verdiend.');
      const plain = { ...c, texts: { ...c.texts, name: 'Testloper' }, options: { ...c.options, profile: false } };
      const l = layoutFor(plain, '30x40');
      expect(l.shortened.title).toBe(true);
      expect(orderable(plain, '30x40').success).toBe(true);
    }
  });
});

describe('zinnen', () => {
  it('knipt alleen op het einde van een zin', () => {
    expect(sentencePrefixes('Een. Twee! Drie?')).toEqual(['Een. Twee! Drie?', 'Een. Twee!', 'Een.']);
    expect(sentencePrefixes('42,2 km in 3:45:10, gemiddeld 5:20/km. Je snelste was km 9 (4:52/km).')).toEqual(['42,2 km in 3:45:10, gemiddeld 5:20/km. Je snelste was km 9 (4:52/km).', '42,2 km in 3:45:10, gemiddeld 5:20/km.']);
    expect(sentencePrefixes('Gestart in St. Truiden met bv. Anna. Klaar.')).toEqual(['Gestart in St. Truiden met bv. Anna. Klaar.', 'Gestart in St. Truiden met bv. Anna.']);
    expect(sentencePrefixes('En toen... nog vijf km. "Komaan!" Gehaald.')).toEqual(['En toen... nog vijf km. "Komaan!" Gehaald.', 'En toen... nog vijf km. "Komaan!"', 'En toen... nog vijf km.']);
    expect(sentencePrefixes('Snelste km: 9. Zwaarste km: 36.')).toEqual(['Snelste km: 9. Zwaarste km: 36.', 'Snelste km: 9.']);
    expect(sentencePrefixes('geen enkel leesteken')).toEqual(['geen enkel leesteken']);
    expect(sentencePrefixes('  ')).toEqual([]);
  });
});

describe('meldingen', () => {
  const full = (): PosterConfig => {
    const b = tallMarathon();
    return { ...b, orientation: 'liggend', options: { ...b.options, profile: true }, texts: { ...b.texts, title: 'Marathon van Duisburg met Wim en de rest', sub: 'Zondag 18 mei 2025 · Duisburg, langs de Rijn', name: 'Anna-Maria Vandenbroucke-Vanderstappen', msg: 'Voor iedereen die mee liep, riep, wachtte en reed. Volgend jaar opnieuw, en dan allemaal!' } };
  };

  it('past niet: zegt wat te lang is en wat je kan doen; wie dat doet, kan bestellen', () => {
    const c = full();
    const message = fitProblem(layoutFor(c, '30x40'))!;
    expect(message).toBe('Je poster past niet: er staat te veel tekst op. Maak de titel, de datum en plaats, de naam en de persoonlijke boodschap korter, of zet de markeringen en het hoogteprofiel uit, tot alles past.');
    const res = orderable(c, '30x40');
    expect(res.success).toBe(false);
    expect(res.error!.issues).toEqual([expect.objectContaining({ path: ['design', 'past'], message })]);
    const shorter = { ...c, texts: { ...c.texts, title: 'Marathon', sub: 'Zondag 18 mei 2025', name: 'Anna', msg: 'Samen!' } };
    expect(orderable(shorter, '30x40').success).toBe(true);
    const off = { ...c, texts: { ...c.texts, msg: '' }, options: { ...c.options, marks: false, profile: false } };
    expect(orderable(off, '30x40').success).toBe(true);
  });

  it('ingekort: de klant krijgt te zien wat er veranderde', () => {
    const b = { width: 0, height: 0, mapHeight: 0, map: { x: 0, y: 0, w: 0, h: 0 }, foot: { x: 0, y: 0, w: 0, h: 0 }, overflow: false, lines: { title: 1, sub: 1, name: 1, msg: 1 }, hasNotes: true, hasProfile: true };
    expect(shortenedNotices({ ...b, shortened: { story: 'nee', legend: false, profile: false, title: false } })).toEqual([]);
    expect(shortenedNotices({ ...b, shortened: { story: 'ingekort', legend: false, profile: false, title: false } })).toEqual(['Het verhaal is ingekort zodat alles op de poster past.']);
    expect(shortenedNotices({ ...b, shortened: { story: 'weg', legend: true, profile: true, title: true } })).toHaveLength(4);
  });
});

describe('grotere route bij staand', () => {
  it('de kaart krijgt minstens het gevraagde deel van de hoogte, en markers blijven binnen de kaart', () => {
    for (const share of [0.4, 0.45, 0.5, 0.55])
      for (const format of ['30x40', '50x70'] as const) {
        const { layout } = render(tallMarathon(), format, share);
        expect(layout.overflow).toBe(false);
        expect(layout.mapHeight / layout.height).toBeGreaterThanOrEqual(share - 1e-6);
        expect(problems(tallMarathon(), format, share)).toEqual([]);
      }
  });

  it('het noorden blijft boven: de verhoudingen van de route veranderen niet', () => {
    const c = tallMarathon();
    const { svg } = render({ ...c, options: { ...c.options, colour: 'effen' } }, '30x40');
    const pts = svg.match(/<polyline points="([^"]+)"/)![1]!.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
    const [a, b] = [0, 400];
    const scale = (pts[b]![1] - pts[a]![1]) / (c.route.points[b]![1] - c.route.points[a]![1]);
    expect(scale).toBeGreaterThan(0);
    expect((pts[b]![0] - pts[a]![0]) / (c.route.points[b]![0] - c.route.points[a]![0])).toBeCloseTo(scale, 3);
  });
});

describe('Zone 3 (geparkeerd) blijft werken', () => {
  it('beide stijlen, staand en liggend, één en meerdere routes', async () => {
    for (const orientation of ['staand', 'liggend'] as const)
      for (const style of ['lijnen', 'ringen'] as const)
        for (const silhouette of [false, true])
          for (const c of [
            await singleConfig('heuvels.gpx', { collection: 'zone3', orientation, zone3: { style, silhouette } }),
            await multiConfig(TRIATHLON, 'onderdelen', { collection: 'zone3', orientation, zone3: { style, silhouette } }),
            await multiConfig(STAGES, 'etappes', { collection: 'zone3', orientation, zone3: { style, silhouette } }),
          ])
            for (const format of ['30x40', '50x70'] as const) {
              expect(render(c, format).layout.overflow).toBe(false);
              expect(problems(c, format)).toEqual([]);
              expect(render(c, format).svg).toContain('TAPER · ZONE 3');
            }
  });
});

describe('9 routes (maximum sinds 21 december 2026)', () => {
  const texts = { title: 'Negen dagen door de woestijn', sub: 'April 2026 · verzonnen etappes', name: 'Testloper', msg: 'Elke meter verdiend.' };
  const cases = async () => {
    const out: { id: string; config: PosterConfig; format: Format }[] = [];
    for (const layout of ['raster', 'kaart'] as const)
      for (const orientation of ['staand', 'liggend'] as const) {
        const base = await multiConfig(STAGES_9, 'etappes', { layout, orientation });
        for (const format of ['30x40', '50x70'] as const)
          for (const profile of [false, true])
            for (const title of [texts.title, 'Woestijntocht'])
              out.push({ id: `${layout} ${orientation} ${format} profiel ${profile} ${title}`, format, config: { ...base, options: { ...base.options, profile }, texts: { ...base.texts, ...texts, title } } });
      }
    return out;
  };

  it('ofwel past alles (binnen de poster, kaart minstens 40 %), ofwel is bestellen geblokkeerd met een uitleg', async () => {
    const blocked: string[] = [];
    for (const c of await cases()) {
      const l = layoutFor(c.config, c.format);
      if (l.overflow) blocked.push(c.id);
      else expect(problems(c.config, c.format), c.id).toEqual([]);
      expect(fitProblem(l) === null, c.id).toBe(orderable(c.config, c.format).success);
    }
    // Only one map, portrait 30 x 40, with a title on two lines, a name and a message: the ninth legend row does not fit.
    // The customer gets "Maak de titel ... korter" (phase 17 rules, unchanged). Everything else fits.
    expect(blocked.sort()).toEqual(
      [
        'kaart staand 30x40 profiel false Negen dagen door de woestijn',
        'kaart staand 30x40 profiel true Negen dagen door de woestijn',
      ].sort(),
    );
  });

  // Decided by Martijn on 21 December 2026 (option 2): when one map does not fit but the grid does, the message says so.
  it('past één kaart niet, dan stelt de melding het raster voor, in de editor en op de server', async () => {
    const base = await multiConfig(STAGES_9, 'etappes', { layout: 'kaart' });
    const c: PosterConfig = { ...base, texts: { ...base.texts, ...texts } };
    expect(layoutFor(c, '30x40').overflow).toBe(true);
    expect(gridWouldFit(c, '30x40')).toBe(true);
    const message = posterFitProblem(c, '30x40');
    expect(message).toBe(
      'Je poster past niet: er staat te veel tekst op. Maak de titel korter, tot alles past. Of kies "Raster, één kaartje per etappe": dan past alles.',
    );
    const res = orderable(c, '30x40');
    expect(res.success).toBe(false);
    expect(res.error!.issues).toEqual([expect.objectContaining({ path: ['design', 'past'], message })]);
    // Following the advice works.
    expect(orderable({ ...c, multi: { ...c.multi!, layout: 'raster' } }, '30x40').success).toBe(true);
    // Fits already: no message, and the grid is not suggested for a poster that fits.
    expect(posterFitProblem(c, '50x70')).toBeNull();
  });

  it('het raster wordt nooit voorgesteld waar het niet kan of niet helpt', async () => {
    const long = { title: 'Een hele lange titel van veertig tekens!', sub: 'Zondag 18 mei 2025 · Duisburg, langs de Rijn en door de oude', name: 'Anna-Maria Vandenbroucke-Vanderstappen', msg: 'Voor iedereen die mee liep, riep, wachtte en reed. Volgend jaar opnieuw, en dan allemaal!' };
    // Parts of one race (triathlon): there is no grid.
    const tri = await multiConfig(TRIATHLON, 'onderdelen', { orientation: 'liggend' });
    const triFull = { ...tri, options: { ...tri.options, profile: true }, texts: { ...tri.texts, ...long } };
    expect(gridWouldFit(triFull, '30x40')).toBe(false);
    // Already a grid, or a single route.
    const grid = await multiConfig(STAGES_9, 'etappes', { layout: 'raster' });
    expect(gridWouldFit(grid, '30x40')).toBe(false);
    expect(gridWouldFit(tallMarathon(), '30x40')).toBe(false);
    // The advice is never wrong: with the longest texts, wherever one map does not fit, the grid is suggested and can be ordered.
    for (const orientation of ['staand', 'liggend'] as const)
      for (const format of ['30x40', '50x70'] as const) {
        const stages = await multiConfig(STAGES_9, 'etappes', { layout: 'kaart', orientation });
        const crowded = { ...stages, texts: { ...stages.texts, ...long } };
        if (!layoutFor(crowded, format).overflow) continue;
        expect(posterFitProblem(crowded, format), `${orientation} ${format}`).toContain('Raster, één kaartje per etappe');
        expect(orderable({ ...crowded, multi: { ...crowded.multi!, layout: 'raster' } }, format).success, `${orientation} ${format}`).toBe(true);
      }
    // Without the suggestion, fitProblem() is exactly what it was.
    expect(fitProblem(layoutFor(triFull, '30x40'))).toBe(posterFitProblem(triFull, '30x40'));
  });

  it('raster: 3 × 3 kaartjes, staand en liggend', async () => {
    for (const orientation of ['staand', 'liggend'] as const) {
      const c = await multiConfig(STAGES_9, 'etappes', { layout: 'raster', orientation });
      const { svg } = render(c, '30x40');
      const grid = svg.match(/<g data-multi="raster" data-legs="9">.*?<\/g>/)![0];
      const boxes = [...grid.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="[\d.]+" height="[\d.]+" fill="[^"]+" opacity="0.05"\/>/g)];
      expect(boxes, orientation).toHaveLength(9);
      expect(new Set(boxes.map((b) => b[1])).size, orientation).toBe(3);
      expect(new Set(boxes.map((b) => b[2])).size, orientation).toBe(3);
    }
  });

  it('negen verschillende kleuren op de poster, in elke stijl', async () => {
    for (const layout of ['raster', 'kaart'] as const) {
      const c = await multiConfig(STAGES_9, 'etappes', { layout });
      for (const style of POSTER_STYLES) {
        const { svg } = render({ ...c, options: { ...c.options, style } }, '30x40');
        // Raster: the grid group (no nested groups). Kaart: the group with the lines (after the texture, which has its own groups).
        const from = svg.indexOf(`<g data-multi="${layout}" data-legs="9">`);
        expect(from, `${layout} ${style}`).toBeGreaterThan(-1);
        const g = layout === 'raster' ? svg.slice(from).match(/^.*?<\/g>/)![0] : svg.slice(from).match(/<g fill="none" stroke-width="[^"]+"[^>]*>(.*?)<\/g>/)![1]!;
        const colours = new Set([...g.matchAll(/<polyline[^>]* stroke="(#[0-9a-f]{6})"/g)].map((m) => m[1]));
        expect(colours.size, `${layout} ${style}`).toBe(9);
      }
    }
  });
});

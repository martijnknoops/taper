import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTES, STYLE_INFO, renderPosterSvg } from '@/lib/poster/render';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { POSTER_SPORTS, POSTER_STYLES, type PosterConfig } from '@/lib/poster/types';
import { checkoutSchema } from '@/lib/orders/validation';
import { factsForSport } from '@/lib/route/facts';
import { fitSport } from '@/lib/route/fit';
import { gpxSport, parseGpx } from '@/lib/route/gpx';
import { sportFromFile } from '@/lib/route/multi';
import { SLOGAN } from '@/lib/site';
import { checkStory } from '@/lib/story/check';
import { templateStory } from '@/lib/story/template';
import { singleConfig } from './fixtures';

/** Phase 15, parts A to C: sports, six colours, slogan. Delivery time: levertijd.test.ts. */

describe('sport herkennen in het bestand', () => {
  it.each([
    ['hiking', 'wandelen'],
    ['hike', 'wandelen'],
    ['Walk', 'wandelen'],
    ['walking', 'wandelen'],
    ['Wandelen', 'wandelen'],
    ['running', 'lopen'],
    ['trail_running', 'lopen'],
    ['cycling', 'fietsen'],
    ['open_water_swimming', 'zwemmen'],
    ['snowboard', null],
    ['', null],
  ])('GPX-type "%s" → %s', (raw, sport) => {
    expect(sportFromFile(gpxSport(raw))).toBe(sport);
  });

  it.each([
    ['hiking', 'wandelen'],
    ['walking', 'wandelen'],
    ['running', 'lopen'],
    ['cycling', 'fietsen'],
    ['swimming', 'zwemmen'],
    ['alpineSkiing', null],
  ])('FIT-sport "%s" → %s', (raw, sport) => {
    expect(sportFromFile(fitSport(raw))).toBe(sport);
  });

  it('leest het type uit een volledig GPX-bestand', () => {
    const xml = fs.readFileSync('tests/fixtures/heuvels.gpx', 'utf8').replace('<type>running</type>', '<type>hiking</type>');
    expect(parseGpx(xml).sport).toBe('walk');
  });
});

const withSport = (c: PosterConfig, sport: PosterConfig['sport'], options: Partial<PosterConfig['options']> = {}): PosterConfig => ({
  ...c,
  sport,
  facts: factsForSport(c.facts, sport),
  options: { ...c.options, marks: true, ...options },
});
const svg = (c: PosterConfig) => renderPosterSvg(c, { widthMm: 300, heightMm: 400 });

describe('poster en verhaal per sport', () => {
  it('wandelen: geen snelste km en geen tempo, wel de zwaarste km op hoogtemeters', async () => {
    const base = await singleConfig('heuvels.gpx');
    const asWalk = withSport(base, 'wandelen', { showPace: false, colour: 'hoogte' });
    const walk = svg({ ...asWalk, texts: { ...asWalk.texts, story: templateStory(asWalk.facts, 'nuchter', undefined, 'wandelen') } });
    expect(walk).not.toContain('Snelste km');
    // The legend wraps the last word to a second line.
    expect(walk).toMatch(/Zwaarste km: km \d+, \d+/);
    expect(walk).not.toMatch(/Zwaarste km: km \d+, \d+:\d+/);
    expect(walk).not.toMatch(/\d\/km|km\/u/);
    const run = svg(withSport(base, 'lopen'));
    expect(run).toContain('Snelste km');
    expect(svg(withSport(base, 'fietsen'))).toContain('km/u');
  });

  it('het sjabloonverhaal gebruikt de woorden van de sport en slaagt voor de controle', async () => {
    const { facts } = await singleConfig('heuvels.gpx');
    const own = { wandelen: /wandelde/, lopen: /liep/, fietsen: /reed/, zwemmen: /zwom/ };
    for (const sport of POSTER_SPORTS) {
      const f = factsForSport(facts, sport);
      for (const tone of ['nuchter', 'trots', 'kort'] as const) {
        const story = templateStory(f, tone, undefined, sport);
        expect(checkStory(story, f, '', '', undefined, sport), `${sport}/${tone}: ${story}`).toEqual({ ok: true, problems: [] });
        if (sport === 'wandelen') expect(story).not.toMatch(/snelste|gemiddeld|\/km/i);
      }
      expect(templateStory(f, 'trots', undefined, sport)).toMatch(own[sport]);
    }
  });

  it('een verhaal met een woord van een andere sport wordt geweigerd', async () => {
    const { facts } = await singleConfig('heuvels.gpx');
    expect(checkStory('Je liep door de heuvels.', facts, '', '', undefined, 'wandelen').ok).toBe(false);
    expect(checkStory('Je wandelde door de heuvels.', facts, '', '', undefined, 'wandelen').ok).toBe(true);
  });

  it('de sport gaat mee met de bestelling; een ontwerp van vroeger zonder sport blijft geldig', async () => {
    const c = await singleConfig('heuvels.gpx');
    const input = (config: PosterConfig) => ({
      design: { config, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
      email: 'sport@voorbeeld.test',
      phone: '',
      billing: { firstName: 'Test', lastName: 'Sport', street: 'Voorbeeldstraat', houseNumber: '5', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
      isGift: false,
      acceptTerms: true,
    });
    expect(checkoutSchema.parse(input(withSport(c, 'wandelen'))).design.config.sport).toBe('wandelen');
    expect(checkoutSchema.safeParse(input(c)).success).toBe(true);
    expect(checkoutSchema.safeParse(input({ ...c, sport: 'skien' as never })).success).toBe(false);
  });
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

describe('zes kleuren', () => {
  it('nieuwe namen, oude sleutels', () => {
    expect(Object.fromEntries(POSTER_STYLES.map((s) => [s, STYLE_INFO[s].label]))).toEqual({
      basis: 'Krijtwit',
      nachtrit: 'Nachtblauw',
      baanronde: 'Kobalt',
      bospad: 'Bosgroen',
      ochtendloop: 'Perzik',
      antraciet: 'Antraciet',
    });
  });

  it('Antraciet haalt WCAG AA: tekst 4,5; lijnen en de grote cijfers in de bolletjes 3', () => {
    const p = PALETTES.antraciet;
    expect(contrast(p.ink, p.paper)).toBeGreaterThanOrEqual(4.5);
    for (const c of [p.line, p.fast, p.slow, p.mark]) expect(contrast(c, p.paper)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.markInk, p.mark)).toBeGreaterThanOrEqual(3);
  });

  it('elke stijl geeft een poster in haar eigen kleur', () => {
    const c = demoPosterConfig('half');
    for (const s of POSTER_STYLES) expect(svg({ ...c, options: { ...c.options, style: s } })).toContain(PALETTES[s].paper);
  });
});

describe('slogan', () => {
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      if (d.isDirectory()) return walk(p);
      return /\.(tsx?|md|json|css)$/.test(d.name) ? [p] : [];
    });

  it('de oude slogan staat nergens meer op de site of in de mails', () => {
    expect(SLOGAN).toBe('Elke kilometer verdient een plek.');
    const old = /rust\s+is\s+(ook\s+)?training/i;
    const files = [...['app', 'components', 'content', 'emails', 'lib'].flatMap(walk), 'README.md', 'docs/Taper Zone 2.html'];
    expect(files.filter((f) => old.test(fs.readFileSync(f, 'utf8')))).toEqual([]);
  });
});

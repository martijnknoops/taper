import { describe, expect, it } from 'vitest';
import { checkoutSchema, posterConfigSchema } from '@/lib/orders/validation';
import { createOrder } from '@/lib/orders/checkout';
import { PRICES } from '@/lib/pricing';
import {
  MAX_LEGS,
  MAX_TOTAL_POINTS,
  applyDefaults,
  buildMultiRoute,
  computeTransitions,
  fitLegs,
  moveLeg,
  sortByStart,
} from '@/lib/route/multi';
import { DEFAULT_TRIM_M } from '@/lib/route/process';
import { RouteError } from '@/lib/route/types';
import { checkStory } from '@/lib/story/check';
import { factsAsText } from '@/lib/story/facts-text';
import { templateStory } from '@/lib/story/template';
import { storyRequestSchema } from '@/lib/story/service';
import { TONES, type PosterConfig } from '@/lib/poster/types';
import { DUATHLON, STAGES, STAGES_9, TRIATHLON, legsFrom, multiConfig, parseFixture } from './fixtures';

const T1 = 185;
const T2 = 100;
const near = (v: number, target: number, tol: number) => expect(Math.abs(v - target)).toBeLessThanOrEqual(tol);

describe('multisport-FIT opsplitsen', () => {
  it('één FIT met zwemmen, wissel, fietsen, wissel, lopen geeft drie onderdelen', async () => {
    const parsed = await parseFixture('triatlon.fit');
    expect(parsed.legs).toHaveLength(3);
    expect(parsed.legs!.map((l) => l.sport)).toEqual(['swim', 'ride', 'run']);
    const legs = await legsFrom(['triatlon.fit'], 'onderdelen');
    expect(legs.map((l) => l.name)).toEqual(['Zwemmen', 'Fietsen', 'Lopen']);
    expect(legs.map((l) => l.sport)).toEqual(['zwemmen', 'fietsen', 'lopen']);
    near(legs[0]!.facts.distanceM, 1500, 30);
    near(legs[1]!.facts.distanceM, 40000, 200);
    near(legs[2]!.facts.distanceM, 10000, 60);
    expect(legs.map((l) => l.facts.durationS)).toEqual([1725, 4000, 2850]);
  });

  it('losse bestanden werken ook en geven dezelfde onderdelen', async () => {
    const legs = await legsFrom(TRIATHLON, 'onderdelen');
    expect(legs.map((l) => l.name)).toEqual(['Zwemmen', 'Fietsen', 'Lopen']);
    expect(legs.map((l) => l.facts.durationS)).toEqual([1725, 4000, 2850]);
  });

  it('een gewone FIT (één sessie) wordt niet gesplitst', async () => {
    expect((await parseFixture('loop-10k.fit')).legs).toBeUndefined();
  });
});

describe('wissels', () => {
  it('T1 en T2 uit de tijdstempels, bij losse bestanden en bij één FIT', async () => {
    expect(computeTransitions(await legsFrom(TRIATHLON, 'onderdelen'))).toEqual([T1, T2]);
    expect(computeTransitions(await legsFrom(['triatlon.fit'], 'onderdelen'))).toEqual([T1, T2]);
  });

  it('weglaten als de tijden het niet toelaten', () => {
    const leg = (startMs: number | null, endMs: number | null) => ({ startMs, endMs });
    expect(computeTransitions([leg(0, 1000), leg(null, null)])).toEqual([null]);
    expect(computeTransitions([leg(0, 10_000), leg(5_000, 20_000)])).toEqual([null]); // overlap
    expect(computeTransitions([leg(0, 1000), leg(1000 + 3 * 3600 * 1000, 2e7)])).toEqual([null]); // a different moment
    expect(computeTransitions([leg(0, 1000), leg(61_000, 2e5)])).toEqual([60]);
  });

  it('de totale tijd van een triatlon is de eindtijd, wissels inbegrepen; bij etappes de som', async () => {
    const tri = await multiConfig(TRIATHLON, 'onderdelen');
    expect(tri.facts.durationS).toBe(1725 + T1 + 4000 + T2 + 2850);
    const stages = await multiConfig(STAGES, 'etappes');
    expect(stages.facts.durationS).toBe(stages.multi!.legs.reduce((s, l) => s + l.facts.durationS!, 0));
    expect(stages.multi!.transitions).toEqual([]);
  });
});

describe('volgorde', () => {
  it('chronologisch na het uploaden, ook als de bestanden door elkaar komen', async () => {
    const legs = await legsFrom([TRIATHLON[2]!, TRIATHLON[0]!, TRIATHLON[1]!], 'onderdelen');
    expect(applyDefaults(sortByStart(legs), 'onderdelen').map((l) => l.name)).toEqual(['Zwemmen', 'Fietsen', 'Lopen']);
  });

  it('verplaatsen past namen, privacyzone en wissels aan', async () => {
    const legs = await legsFrom(DUATHLON, 'onderdelen');
    expect(legs.map((l) => l.name)).toEqual(['Lopen 1', 'Fietsen', 'Lopen 2']);
    const moved = applyDefaults(moveLeg(legs, 2, 0), 'onderdelen');
    expect(moved.map((l) => l.fileName)).toEqual([DUATHLON[2], DUATHLON[0], DUATHLON[1]]);
    expect(moved.map((l) => [l.trimStart, l.trimEnd])).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
    expect(computeTransitions(moved)).toEqual([null, 70]);
  });

  it('moveLeg negeert ongeldige posities', () => {
    expect(moveLeg([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
    expect(moveLeg([1, 2, 3], 2, 1)).toEqual([1, 3, 2]);
  });

  it('een zelf gekozen naam blijft staan', async () => {
    const legs = await legsFrom(STAGES.slice(0, 3), 'etappes');
    legs[1] = { ...legs[1]!, name: 'Duinen', autoName: false };
    expect(applyDefaults(moveLeg(legs, 1, 0), 'etappes').map((l) => l.name)).toEqual(['Duinen', 'Etappe 2', 'Etappe 3']);
  });
});

describe('privacyzone per onderdeel', () => {
  const span = (c: Awaited<ReturnType<typeof multiConfig>>, i: number) => {
    const l = c.multi!.legs[i]!;
    return c.route.points[l.to - 1]![3] - c.route.points[l.from]![3];
  };

  it('standaard alleen aan het begin van het eerste en het einde van het laatste onderdeel', async () => {
    const c = await multiConfig(TRIATHLON, 'onderdelen');
    expect(c.multi!.legs.map((l) => [l.trimmedStartM, l.trimmedEndM])).toEqual([
      [DEFAULT_TRIM_M, 0],
      [0, 0],
      [0, DEFAULT_TRIM_M],
    ]);
    near(span(c, 0), c.multi!.legs[0]!.facts.distanceM - DEFAULT_TRIM_M, 25);
    near(span(c, 1), c.multi!.legs[1]!.facts.distanceM, 25);
    near(span(c, 2), c.multi!.legs[2]!.facts.distanceM - DEFAULT_TRIM_M, 25);
    // The numbers stay those of the complete files.
    near(c.multi!.legs[0]!.facts.distanceM, 1500, 30);
  });

  it('per bestand aan te zetten', async () => {
    const legs = await legsFrom(STAGES.slice(0, 3), 'etappes');
    legs[1] = { ...legs[1]!, trimStart: true, trimEnd: true, autoTrim: false };
    const r = buildMultiRoute(applyDefaults(legs, 'etappes'), 'etappes', 500);
    expect(r.legs.map((l) => [l.trimmedStartM, l.trimmedEndM])).toEqual([
      [500, 0],
      [500, 500],
      [0, 500],
    ]);
  });

  it('de onderdelen sluiten op elkaar aan (één gedeeld assenstelsel), zonder echte coördinaten', async () => {
    const c = await multiConfig(TRIATHLON, 'onderdelen');
    for (let i = 0; i < 2; i++) {
      const a = c.route.points[c.multi!.legs[i]!.to - 1]!;
      const b = c.route.points[c.multi!.legs[i + 1]!.from]!;
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(150);
    }
    expect(Math.min(...c.route.points.map((p) => p[0]))).toBe(0);
    expect(Math.min(...c.route.points.map((p) => p[1]))).toBe(0);
    expect(c.route.points.every((p) => p[4] === null)).toBe(true);
  });
});

describe('maximum 9 en puntengrens', () => {
  // 9 since 21 December 2026 (was 8): a grid of 3 × 3.
  const tenLegs = async () => {
    const legs = await legsFrom(STAGES_9, 'etappes');
    return applyDefaults([...legs, legs[0]!].map((l, i) => ({ ...l, id: `x${i}` })), 'etappes');
  };
  const storyMulti = (c: PosterConfig) => ({
    kind: c.multi!.kind,
    legs: c.multi!.legs.map((l) => ({ name: l.name, sport: l.sport, facts: l.facts })),
    transitions: c.multi!.transitions,
  });
  /** Ten legs for the server: the nine stages plus a copy of the first two points at the end. */
  const tooMany = (c: PosterConfig): PosterConfig => {
    const n = c.route.points.length;
    return {
      ...c,
      route: { ...c.route, points: [...c.route.points, ...c.route.points.slice(0, 2)] },
      multi: { ...c.multi!, legs: [...c.multi!.legs, { ...c.multi!.legs[0]!, from: n, to: n + 2 }] },
    };
  };

  it('MAX_LEGS is 9', () => {
    expect(MAX_LEGS).toBe(9);
  });

  it('in de browser: 9 bestanden lukt, 10 wordt geweigerd', async () => {
    const ten = await tenLegs();
    expect(ten).toHaveLength(10);
    expect(() => buildMultiRoute(ten, 'etappes', DEFAULT_TRIM_M)).toThrow(/maximaal 9 bestanden/);
    expect(() => buildMultiRoute(ten, 'etappes', DEFAULT_TRIM_M)).toThrow(RouteError);
    const nine = buildMultiRoute(ten.slice(0, 9), 'etappes', DEFAULT_TRIM_M);
    expect(nine.legs).toHaveLength(9);
    // 6000 / 9 = 666 points per leg at most: the total limit did not need to grow.
    expect(nine.points.length).toBeLessThanOrEqual(MAX_TOTAL_POINTS);
    for (const l of nine.legs) expect(l.to - l.from).toBeLessThanOrEqual(Math.floor(MAX_TOTAL_POINTS / 9));
  });

  it('in de editor: aanvullen tot 9, de rest geweigerd met een melding', () => {
    const files = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(fitLegs(0, files(9))).toEqual({ accepted: files(9), error: null });
    expect(fitLegs(6, files(3))).toEqual({ accepted: files(3), error: null });
    expect(fitLegs(7, files(3))).toEqual({
      accepted: [0, 1],
      error: 'Je kan maximaal 9 bestanden op één poster zetten. Er zijn nog 2 plaatsen vrij.',
    });
    expect(fitLegs(8, files(2)).error).toBe('Je kan maximaal 9 bestanden op één poster zetten. Er is nog 1 plaats vrij.');
    expect(fitLegs(9, files(1))).toEqual({ accepted: [], error: 'Je kan maximaal 9 bestanden op één poster zetten.' });
    expect(fitLegs(0, files(10)).accepted).toHaveLength(9);
  });

  it('op de server (bestelling): 9 routes toegelaten, 10 geweigerd', async () => {
    const c = await multiConfig(STAGES_9, 'etappes', { layout: 'raster' });
    expect(c.multi!.legs).toHaveLength(9);
    expect(posterConfigSchema.safeParse(c).success).toBe(true);
    const res = posterConfigSchema.safeParse(tooMany(c));
    expect(res.success).toBe(false);
    expect(JSON.stringify(res.error!.issues)).toMatch(/Maximaal 9 routes/);
  });

  it('verhaal: 9 routes toegelaten (en het sjabloon klopt), 10 geweigerd', async () => {
    const c = await multiConfig(STAGES_9, 'etappes');
    const multi = storyMulti(c);
    expect(storyRequestSchema.safeParse({ facts: c.facts, tone: 'nuchter', multi }).success).toBe(true);
    for (const tone of TONES) {
      const story = templateStory(c.facts, tone, multi);
      expect(checkStory(story, c.facts, '', '', multi), story).toEqual({ ok: true, problems: [] });
    }
    const ten = { ...multi, legs: [...multi.legs, multi.legs[0]!] };
    expect(storyRequestSchema.safeParse({ facts: c.facts, tone: 'nuchter', multi: ten }).success).toBe(false);
  });

  it(`nooit meer dan ${MAX_TOTAL_POINTS} punten in totaal; de server weigert meer`, async () => {
    const legs = await legsFrom(STAGES, 'etappes');
    const eight = applyDefaults([...legs, legs[3]!, legs[1]!].map((l, i) => ({ ...l, id: `y${i}` })), 'etappes');
    const r = buildMultiRoute(eight, 'etappes', DEFAULT_TRIM_M);
    expect(r.points.length).toBeLessThanOrEqual(MAX_TOTAL_POINTS);
    const c = await multiConfig(STAGES, 'etappes');
    expect(posterConfigSchema.safeParse(c).success).toBe(true);
    const last = c.multi!.legs.length - 1;
    const pad = Array.from({ length: MAX_TOTAL_POINTS + 1 - c.route.points.length }, () => c.route.points[c.route.points.length - 1]!);
    const big = { ...c, route: { ...c.route, points: [...c.route.points, ...pad] } };
    big.multi = { ...c.multi!, legs: c.multi!.legs.map((l, i) => (i === last ? { ...l, to: big.route.points.length } : l)) };
    expect(big.route.points.length).toBe(MAX_TOTAL_POINTS + 1);
    expect(posterConfigSchema.safeParse(big).success).toBe(false);
  });

  it('de server weigert een verdeling met gaten, wissels bij etappes en een raster bij onderdelen', async () => {
    const c = await multiConfig(TRIATHLON, 'onderdelen');
    expect(posterConfigSchema.safeParse(c).success).toBe(true);
    const gap = { ...c, multi: { ...c.multi!, legs: c.multi!.legs.map((l, i) => (i === 1 ? { ...l, from: l.from + 1 } : l)) } };
    expect(posterConfigSchema.safeParse(gap).success).toBe(false);
    expect(posterConfigSchema.safeParse({ ...c, multi: { ...c.multi!, layout: 'raster' } }).success).toBe(false);
    const s = await multiConfig(STAGES, 'etappes', { layout: 'raster' });
    expect(posterConfigSchema.safeParse(s).success).toBe(true);
    expect(posterConfigSchema.safeParse({ ...s, multi: { ...s.multi!, transitions: [10, 10, 10, 10, 10] } }).success).toBe(false);
  });
});

describe('meerdere routes kosten hetzelfde als één route (besloten 17 december 2026)', () => {
  it('de server aanvaardt de bestelling, aan de prijs van één route', async () => {
    expect(PRICES.multiRouteSurcharge).toBe(0);
    const config = await multiConfig(TRIATHLON, 'onderdelen');
    const data = checkoutSchema.parse({
      design: { config, product: { format: '30x40', paper: 'mat', frame: 'geen' } },
      email: 'triatleet@voorbeeld.test',
      billing: { firstName: 'Test', lastName: 'Triatleet', street: 'Wisselstraat', houseNumber: '1', addition: '', postalCode: '9000', city: 'Gent', country: 'BE' },
      isGift: false,
      acceptTerms: true,
    });
    const order = await createOrder(data);
    expect(order.totalCents).toBe(PRICES.poster['30x40']);
  });
});

describe('verhaal met meerdere onderdelen', () => {
  it('feiten per onderdeel en totaal, geen route', async () => {
    const c = await multiConfig(TRIATHLON, 'onderdelen');
    const multi = { kind: c.multi!.kind, legs: c.multi!.legs.map((l) => ({ name: l.name, sport: l.sport, facts: l.facts })), transitions: c.multi!.transitions };
    const text = factsAsText({ facts: c.facts, tone: 'nuchter', place: 'Gent', note: '', multi });
    expect(text).toContain('Aantal onderdelen: 3');
    expect(text).toContain('Onderdeel 1: Zwemmen (zwemmen), 1,5 km in 28:45');
    expect(text).toContain('Wissel T1: 3:05');
    expect(text).toContain('Wissel T2: 1:40');
    expect(text).toContain('Totale tijd: 2:27:40 (wissels inbegrepen)');
    expect(storyRequestSchema.safeParse({ facts: c.facts, tone: 'kort', multi }).success).toBe(true);
  });

  it('het sjabloon klopt voor elke toon, bij onderdelen en etappes', async () => {
    for (const [files, kind] of [
      [TRIATHLON, 'onderdelen'],
      [DUATHLON, 'onderdelen'],
      [STAGES, 'etappes'],
    ] as const) {
      const c = await multiConfig([...files], kind);
      const multi = { kind, legs: c.multi!.legs.map((l) => ({ name: l.name, sport: l.sport, facts: l.facts })), transitions: c.multi!.transitions };
      for (const tone of TONES) {
        const story = templateStory(c.facts, tone, multi);
        expect(checkStory(story, c.facts, '', '', multi), story).toEqual({ ok: true, problems: [] });
      }
    }
  });

  it('elk getal wordt gecontroleerd tegen alle onderdelen en het totaal', async () => {
    const c = await multiConfig(TRIATHLON, 'onderdelen');
    const multi = { kind: c.multi!.kind, legs: c.multi!.legs.map((l) => ({ name: l.name, sport: l.sport, facts: l.facts })), transitions: c.multi!.transitions };
    expect(checkStory('Zwemmen in 28:45, fietsen in 1:06:40, lopen in 47:30. Na T1 van 3:05 en T2 van 1:40 klokte je 2:27:40.', c.facts, '', '', multi).ok).toBe(true);
    expect(checkStory('Lopen in 47:31.', c.facts, '', '', multi).ok).toBe(false);
    expect(checkStory('Fietsen 41,0 km.', c.facts, '', '', multi).ok).toBe(false);
    // Without the legs, a leg time is not allowed.
    expect(checkStory('Lopen in 47:30.', c.facts).ok).toBe(false);
  });
});

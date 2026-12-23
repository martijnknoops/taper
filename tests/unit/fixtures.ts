import fs from 'node:fs';
import type { DiscountRule } from '@/lib/discount';
import { parseFit } from '@/lib/route/fit';
import { parseGpx } from '@/lib/route/gpx';
import { applyDefaults, buildMultiRoute, loadLeg, type LoadedLeg } from '@/lib/route/multi';
import { DEFAULT_TRIM_M, ZONE3_ELEVATION_WEIGHT, processRaw, routeForPoster } from '@/lib/route/process';
import { templateStory } from '@/lib/story/template';
import { DEFAULT_OPTIONS, DEFAULT_ZONE3, type Collection, type MultiKind, type MultiLayout, type Orientation, type PosterConfig, type Zone3Options } from '@/lib/poster/types';
import type { ParsedFile } from '@/lib/route/types';

/** Test helpers for phase 11: everything from the self-made files in tests/fixtures/. */
export const TRIATHLON = ['triatlon-1-zwemmen.gpx', 'triatlon-2-fietsen.gpx', 'triatlon-3-lopen.gpx'];
export const DUATHLON = ['duatlon-1-lopen.gpx', 'duatlon-2-fietsen.gpx', 'duatlon-3-lopen.gpx'];
export const STAGES = [1, 2, 3, 4, 5, 6].map((i) => `etappe-${i}.gpx`);
/** The maximum (MAX_LEGS, 9 since 21 December 2026): nine invented stages. */
export const STAGES_9 = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `etappe-${i}.gpx`);

export async function parseFixture(file: string): Promise<ParsedFile> {
  const buf = fs.readFileSync(`tests/fixtures/${file}`);
  if (file.endsWith('.fit')) return parseFit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  return parseGpx(buf.toString('utf8'));
}

export async function legsFrom(files: string[], kind: MultiKind): Promise<LoadedLeg[]> {
  const legs: LoadedLeg[] = [];
  for (const f of files) {
    const parsed = await parseFixture(f);
    if (parsed.legs) parsed.legs.forEach((l, i) => legs.push(loadLeg(l.points, { id: `${f}-${i}`, fileName: f, sport: l.sport })));
    else legs.push(loadLeg(parsed.points, { id: f, fileName: f, sport: parsed.sport }));
  }
  return applyDefaults(legs, kind);
}

export async function multiConfig(
  files: string[],
  kind: MultiKind,
  o: { collection?: Collection; orientation?: Orientation; layout?: MultiLayout; zone3?: Partial<Zone3Options> } = {},
): Promise<PosterConfig> {
  const legs = await legsFrom(files, kind);
  const r = buildMultiRoute(legs, kind, DEFAULT_TRIM_M, o.collection === 'zone3' ? ZONE3_ELEVATION_WEIGHT : 0);
  const multi = { kind, layout: o.layout ?? 'kaart', legs: r.legs, transitions: r.transitions };
  const storyMulti = { kind, legs: r.legs.map((l) => ({ name: l.name, sport: l.sport, facts: l.facts })), transitions: r.transitions };
  return {
    version: 1,
    collection: o.collection ?? 'zone2',
    orientation: o.orientation ?? 'staand',
    ...(o.collection === 'zone3' ? { zone3: { ...DEFAULT_ZONE3, ...o.zone3 } } : {}),
    multi,
    options: DEFAULT_OPTIONS,
    texts: { title: 'Testposter', sub: 'Zondag 14 juni 2026', name: '', msg: '', story: templateStory(r.facts, 'nuchter', storyMulti) },
    tone: 'nuchter',
    storySource: 'sjabloon',
    route: { points: r.points, trimmedM: DEFAULT_TRIM_M, demo: false },
    facts: r.facts,
  };
}

export async function singleConfig(file: string, o: { collection?: Collection; orientation?: Orientation; zone3?: Partial<Zone3Options> } = {}): Promise<PosterConfig> {
  const parsed = await parseFixture(file);
  const { full, facts } = processRaw(parsed.points);
  return {
    version: 1,
    collection: o.collection ?? 'zone2',
    orientation: o.orientation ?? 'staand',
    ...(o.collection === 'zone3' ? { zone3: { ...DEFAULT_ZONE3, ...o.zone3 } } : {}),
    options: DEFAULT_OPTIONS,
    texts: { title: 'Testposter', sub: '', name: '', msg: '', story: templateStory(facts, 'nuchter') },
    tone: 'nuchter',
    storySource: 'sjabloon',
    route: { points: routeForPoster(full, DEFAULT_TRIM_M, o.collection === 'zone3' ? ZONE3_ELEVATION_WEIGHT : 0), trimmedM: DEFAULT_TRIM_M, demo: false },
    facts,
  };
}

/** The discount code from before 23 December 2026: € 1 in total, only without a frame. */
export const EURO_1: DiscountRule = { kind: 'eindprijs', amountCents: 100, appliesTo: 'zonder_lijst' };

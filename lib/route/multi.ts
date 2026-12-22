import { factsForSport } from './facts';
import type { LegSport, MultiKind, PosterLeg, PosterSport, RouteFacts, RoutePoint } from '@/lib/poster/types';
import { MAX_POINTS, normalise, processRaw, simplifyTo, smoothXY, toLocal, trimEnds } from './process';
import { RouteError, type FileSport, type RawPoint } from './types';

/**
 * Several routes on one print (phase 11): the parts of one race (triathlon, duathlon) or stages (multi-day).
 * Everything here runs in the browser. Only the result of buildMultiRoute() (trimmed, simplified, no coordinates)
 * and the facts ever leave it.
 */
/** 9 since 21 December 2026 (was 8): a grid of 3 × 3. */
export const MAX_LEGS = 9;
/**
 * Maximum number of route points on one poster, all legs together (see docs/beslissingen.md, phase 11).
 * One leg alone keeps at most MAX_POINTS (1500), like a single route. With 9 legs that is 666 points per leg (5994 in total),
 * still plenty for a small map; the limit did not need to grow with MAX_LEGS (docs/beslissingen.md, 21 December 2026).
 */
export const MAX_TOTAL_POINTS = 6000;
/** A longer gap between two parts is not a transition (another day, or a file that does not belong to the race). */
export const MAX_TRANSITION_S = 2 * 3600;
/** Window of the moving average over x/y for swim legs (GPS in open water zigzags). */
export const SWIM_SMOOTHING = 9;

export interface LoadedLeg {
  id: string;
  fileName: string;
  name: string;
  /** false once the customer typed a name: then we no longer rename it automatically. */
  autoName: boolean;
  sport: LegSport;
  /** The parsed file. Browser memory only, never sent or stored. */
  raw: RawPoint[];
  /** Measured on the complete file, before trimming. */
  facts: RouteFacts;
  startMs: number | null;
  endMs: number | null;
  hasElevation: boolean;
  trimStart: boolean;
  trimEnd: boolean;
  /** false once the customer changed the privacy zone of this leg: then the defaults no longer apply. */
  autoTrim: boolean;
}

export const SPORT_LABELS: Record<LegSport, string> = { wandelen: 'Wandelen', lopen: 'Lopen', fietsen: 'Fietsen', zwemmen: 'Zwemmen', anders: 'Andere sport' };

const FILE_SPORTS: Record<FileSport, PosterSport> = { walk: 'wandelen', run: 'lopen', ride: 'fietsen', swim: 'zwemmen' };

/** Sport from the file, or null when it says nothing we know: then the customer chooses (phase 15, no guess from the pace). */
export function sportFromFile(fileSport: FileSport | null): PosterSport | null {
  return fileSport ? FILE_SPORTS[fileSport] : null;
}

/** Reads one leg from raw points (one file, or one session of a multisport FIT). Throws RouteError. */
export function loadLeg(raw: RawPoint[], meta: { id: string; fileName: string; sport: FileSport | null }): LoadedLeg {
  const { facts } = processRaw(raw);
  const times = raw.filter((p) => p.time !== null).map((p) => p.time!);
  const hasTime = facts.durationS !== null && times.length >= 2;
  return {
    id: meta.id,
    fileName: meta.fileName,
    name: '',
    autoName: true,
    sport: sportFromFile(meta.sport) ?? 'anders',
    raw,
    facts,
    startMs: hasTime ? times[0]! : null,
    endMs: hasTime ? times[times.length - 1]! : null,
    hasElevation: raw.filter((p) => p.ele !== null).length >= Math.max(2, raw.length / 2),
    trimStart: false,
    trimEnd: false,
    autoTrim: true,
  };
}

/**
 * The editor adds files up to MAX_LEGS: the first ones that still fit are kept, the rest is refused with a message
 * (e.g. 7 loaded + 3 new: 2 kept). Pure, so it can be tested without the browser.
 */
export function fitLegs<T>(currentCount: number, incoming: T[]): { accepted: T[]; error: string | null } {
  const room = Math.max(0, MAX_LEGS - currentCount);
  if (incoming.length <= room) return { accepted: incoming, error: null };
  const free = room > 0 ? ` Er ${room === 1 ? 'is' : 'zijn'} nog ${room} plaats${room === 1 ? '' : 'en'} vrij.` : '';
  return { accepted: incoming.slice(0, room), error: `Je kan maximaal ${MAX_LEGS} bestanden op één poster zetten.${free}` };
}

/** Proposed names: Zwemmen, Fietsen, Lopen (numbered when a sport comes back, e.g. a duathlon), or Etappe 1, 2, … */
export function proposeName(kind: MultiKind, legs: Pick<LoadedLeg, 'sport'>[], index: number): string {
  if (kind === 'etappes') return `Etappe ${index + 1}`;
  const sport = legs[index]!.sport;
  if (sport === 'anders') return `Onderdeel ${index + 1}`;
  const same = legs.map((l, i) => (l.sport === sport ? i : -1)).filter((i) => i >= 0);
  return same.length > 1 ? `${SPORT_LABELS[sport]} ${same.indexOf(index) + 1}` : SPORT_LABELS[sport];
}

/**
 * Applies the defaults to every leg that the customer did not change: proposed names, and the privacy zone only at
 * the start of the first and the end of the last leg.
 */
export function applyDefaults(legs: LoadedLeg[], kind: MultiKind): LoadedLeg[] {
  return legs.map((l, i) => ({
    ...l,
    name: l.autoName ? proposeName(kind, legs, i) : l.name,
    trimStart: l.autoTrim ? i === 0 : l.trimStart,
    trimEnd: l.autoTrim ? i === legs.length - 1 : l.trimEnd,
  }));
}

/** Moves one leg (drag and drop, or the keyboard). Returns a new list. */
export function moveLeg<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length || to < 0 || to >= list.length) return list;
  const out = list.slice();
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item!);
  return out;
}

/** Chronological order when every leg has times; otherwise the order stays as uploaded. */
export function sortByStart(legs: LoadedLeg[]): LoadedLeg[] {
  if (legs.some((l) => l.startMs === null)) return legs;
  return legs.slice().sort((a, b) => a.startMs! - b.startMs!);
}

/**
 * Transitions (T1, T2, …): the time between the end of a part and the start of the next one, in whole seconds.
 * null where the times do not allow it (no times, overlap, or more than MAX_TRANSITION_S).
 */
export function computeTransitions(legs: Pick<LoadedLeg, 'startMs' | 'endMs'>[]): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const end = legs[i]!.endMs;
    const start = legs[i + 1]!.startMs;
    const gap = end !== null && start !== null ? (start - end) / 1000 : null;
    out.push(gap !== null && gap >= 0 && gap <= MAX_TRANSITION_S ? Math.round(gap) : null);
  }
  return out;
}

/**
 * Facts for the whole poster. Distance and elevation: the sum. Time: for parts of one race the finish time (legs plus
 * transitions) when every transition is known, otherwise the sum of the legs; for stages the sum of the stages.
 * Pace, splits and fastest/slowest km do not make sense across sports or days, so they stay empty.
 */
export function totalFacts(legs: { facts: RouteFacts; sport: LegSport }[], kind: MultiKind, transitions: (number | null)[]): RouteFacts {
  const durations = legs.map((l) => l.facts.durationS);
  const allTimes = durations.every((d) => d !== null);
  let durationS: number | null = allTimes ? durations.reduce((a, b) => a! + b!, 0)! : null;
  if (durationS !== null && kind === 'onderdelen' && transitions.length === legs.length - 1 && transitions.every((t) => t !== null))
    durationS += transitions.reduce((a, b) => a! + b!, 0)!;
  const gains = legs.map((l) => l.facts.elevationGainM).filter((g): g is number => g !== null);
  return {
    distanceM: legs.reduce((s, l) => s + l.facts.distanceM, 0),
    durationS,
    avgSecPerKm: null,
    isRide: legs.every((l) => l.sport === 'fietsen'),
    elevationGainM: gains.length ? gains.reduce((a, b) => a + b, 0) : null,
    kmSplits: [],
    fastestKm: null,
    slowestKm: null,
    firstHalfSecPerKm: null,
    secondHalfSecPerKm: null,
    date: legs[0]?.facts.date ?? null,
  };
}

export interface MultiRoute {
  points: RoutePoint[];
  legs: PosterLeg[];
  facts: RouteFacts;
  transitions: (number | null)[];
}

/**
 * Builds the poster route from 2 to MAX_LEGS (9) legs:
 * - one shared frame (relative to the first point of the first leg; that origin is not stored), so the legs line up;
 * - privacy zone per leg and side (`trimM` metres where the leg says so);
 * - swim legs get an extra moving average over x/y; the facts stay the measured ones;
 * - at most MAX_TOTAL_POINTS points in total; distance keeps counting from one leg to the next; no times.
 */
export function buildMultiRoute(legs: LoadedLeg[], kind: MultiKind, trimM: number, eleWeight = 0): MultiRoute {
  if (legs.length < 2) throw new RouteError('Voeg minstens twee bestanden toe.');
  if (legs.length > MAX_LEGS) throw new RouteError(`Je kan maximaal ${MAX_LEGS} bestanden op één poster zetten.`);
  const first = legs[0]!.raw.find((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (!first) throw new RouteError('In het eerste bestand vonden we geen route.');
  const origin = { lat: first.lat, lon: first.lon };
  const budget = Math.min(MAX_POINTS, Math.floor(MAX_TOTAL_POINTS / legs.length));

  const all: RoutePoint[] = [];
  const out: PosterLeg[] = [];
  let offset = 0;
  for (const leg of legs) {
    let pts: RoutePoint[];
    const startM = leg.trimStart ? trimM : 0;
    const endM = leg.trimEnd ? trimM : 0;
    try {
      pts = trimEnds(toLocal(leg.raw, origin), startM, endM);
    } catch (e) {
      throw new RouteError(`${leg.name || leg.fileName}: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (leg.sport === 'zwemmen') pts = smoothXY(pts, SWIM_SMOOTHING);
    pts = simplifyTo(pts, budget, eleWeight);
    const d0 = pts[0]![3];
    const from = all.length;
    for (const p of pts) all.push([p[0], p[1], p[2], p[3] - d0 + offset, null]);
    offset += pts[pts.length - 1]![3] - d0;
    out.push({ name: leg.name, sport: leg.sport, from, to: all.length, facts: leg.sport === 'anders' ? leg.facts : factsForSport(leg.facts, leg.sport), trimmedStartM: startM, trimmedEndM: endM });
  }
  const transitions = kind === 'onderdelen' ? computeTransitions(legs) : [];
  return { points: normalise(all), legs: out, facts: totalFacts(legs, kind, transitions), transitions };
}

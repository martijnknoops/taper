import type { PosterConfig, RouteFacts, RoutePoint } from './types';

/**
 * Zone 3: art from the elevation profile (phase 11). Pure geometry, shared by the screen and the print PDF.
 *
 * Honest scaling: one vertical scale (units per metre) for ALL lines, so a higher climb always looks higher. Each line
 * stands on its own baseline and shows the ups and downs within its own stretch (measured from the lowest point of that
 * stretch), like a ridgeline drawing. The automatic scale lets the stretch with the most relief reach AUTO_PEAK line
 * spacings, but never more than REFERENCE_RELIEF_M of relief would: a flat route therefore stays subtle. The customer's
 * "versterking" (gain) only multiplies that scale. It never touches the numbers on the poster (those come from the facts).
 */
export const FLAT_GAIN_PER_10KM = 30;
/** Relief within one line (m) that the automatic scale needs to reach the full AUTO_PEAK height. */
export const REFERENCE_RELIEF_M = 25;
/** Highest peak with the automatic scale, in line spacings. */
export const AUTO_PEAK = 3.5;
/** Samples per line (and per ring): enough for a smooth line, light enough for 80 lines on a phone. */
export const SAMPLES_PER_LINE = 96;
/** Moving average (in samples) over the elevation before drawing. Only for the drawing, never for the numbers. */
export const SMOOTH_WINDOW = 5;

/** Enough elevation data to draw Zone 3: at least half of the points have an elevation. */
export function hasElevation(points: RoutePoint[]): boolean {
  const n = points.filter((p) => p[2] !== null && Number.isFinite(p[2])).length;
  return n >= 2 && n >= points.length / 2;
}

/** Flat route: fewer than FLAT_GAIN_PER_10KM metres of climbing per 10 km. Then the editor suggests the gain slider. */
export function isFlatRoute(f: Pick<RouteFacts, 'elevationGainM' | 'distanceM'>, threshold = FLAT_GAIN_PER_10KM): boolean {
  if (f.elevationGainM === null || f.distanceM <= 0) return false;
  return (f.elevationGainM / f.distanceM) * 10000 < threshold;
}

export function zone3Possible(cfg: Pick<PosterConfig, 'route'>): boolean {
  return hasElevation(cfg.route.points);
}

/** Elevation at distance d (linear between known points; flat before the first and after the last known point). */
export function elevationSampler(points: RoutePoint[]): (d: number) => number | null {
  const known = points.filter((p) => p[2] !== null) as [number, number, number, number, number | null][];
  if (!known.length) return () => null;
  let j = 0;
  return (d: number) => {
    if (d <= known[0]![3]) return known[0]![2];
    const lastK = known[known.length - 1]!;
    if (d >= lastK[3]) return lastK[2];
    if (known[j]![3] > d) j = 0;
    while (j < known.length - 2 && known[j + 1]![3] < d) j++;
    const a = known[j]!;
    const b = known[j + 1]!;
    const f = b[3] > a[3] ? (d - a[3]) / (b[3] - a[3]) : 0;
    return a[2] + f * (b[2] - a[2]);
  };
}

export function movingAverage(v: number[], window = SMOOTH_WINDOW): number[] {
  if (window < 2) return v;
  const h = Math.floor(window / 2);
  return v.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let k = Math.max(0, i - h); k <= Math.min(v.length - 1, i + h); k++) {
      s += v[k]!;
      c++;
    }
    return s / c;
  });
}

export interface Zone3Slice {
  /** Index of the leg (0 for a single route). */
  leg: number;
  /** Smoothed elevations, SAMPLES_PER_LINE values, evenly spread over the slice. */
  values: number[];
  /** Lowest smoothed elevation of this slice: the line's baseline. */
  min: number;
}

/**
 * Divides the route into `count` slices of equal length (with several legs: lines per leg in proportion to its
 * length, at least one each, so every line belongs to exactly one leg).
 */
export function slices(points: RoutePoint[], count: number, legs: { from: number; to: number }[] = [], samples = SAMPLES_PER_LINE): Zone3Slice[] {
  const ranges = legs.length ? legs.map((l) => [points[l.from]![3], points[l.to - 1]![3]] as const) : [[points[0]![3], points[points.length - 1]![3]] as const];
  const lengths = ranges.map(([a, b]) => Math.max(1, b - a));
  const perLeg = allocate(lengths, count);
  const at = elevationSampler(points);
  const out: Zone3Slice[] = [];
  ranges.forEach(([a, b], leg) => {
    const n = perLeg[leg]!;
    const raw: number[] = [];
    // Sample the whole leg at once so the moving average runs smoothly across the line boundaries.
    for (let k = 0; k < n * samples; k++) raw.push(at(a + ((b - a) * k) / (n * samples - 1 || 1)) ?? NaN);
    const firstKnown = raw.find((v) => Number.isFinite(v)) ?? 0;
    let last = firstKnown;
    const filled = raw.map((v) => (Number.isFinite(v) ? (last = v) : last));
    const smooth = movingAverage(filled);
    for (let i = 0; i < n; i++) {
      const values = smooth.slice(i * samples, (i + 1) * samples);
      out.push({ leg, values, min: Math.min(...values) });
    }
  });
  return out;
}

/** Largest-remainder allocation of `total` lines over legs by length, with at least one line per leg. */
export function allocate(lengths: number[], total: number): number[] {
  const n = lengths.length;
  if (total < n) return lengths.map(() => 1);
  const sum = lengths.reduce((a, b) => a + b, 0) || 1;
  const spare = total - n;
  const exact = lengths.map((l) => (l / sum) * spare);
  const out = exact.map((e) => 1 + Math.floor(e));
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]!++;
    left--;
  }
  return out;
}

export interface Zone3Scale {
  /** Largest relief within one line (m). */
  relief: number;
  /** Drawing units per metre of elevation, after the gain. The same for every line. */
  unitsPerM: number;
  /** Automatic units per metre (gain 1). */
  autoUnitsPerM: number;
}

/** One vertical scale for all lines (see the top of this file). `spacing`: distance between two lines, in drawing units. */
export function verticalScale(all: Zone3Slice[], spacing: number, gain: number): Zone3Scale {
  let relief = 0;
  for (const s of all) for (const v of s.values) if (v - s.min > relief) relief = v - s.min;
  const autoUnitsPerM = (AUTO_PEAK * spacing) / Math.max(relief, REFERENCE_RELIEF_M);
  return { relief, autoUnitsPerM, unitsPerM: autoUnitsPerM * gain };
}

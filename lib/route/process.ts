import type { RouteFacts, RoutePoint } from '@/lib/poster/types';
import { computeFacts } from './facts';
import { RouteError, type RawPoint } from './types';

export const DEFAULT_TRIM_M = 300;
export const TRIM_OPTIONS = [0, 200, 300, 500, 1000] as const;
export const MAX_POINTS = 1500;
/**
 * Elevation weight for the simplification of Zone 3 routes: 1 m of climb counts like 5 m sideways, so the
 * elevation profile keeps its shape on straight roads (Zone 2 only needs the shape on the map: weight 0).
 */
export const ZONE3_ELEVATION_WEIGHT = 5;
const R = 6371008.8;

/**
 * Raw file points → local metres. x = east, y = south, relative to `origin` (default: the first point).
 * Several legs share one origin so they line up on one map; it is never stored.
 * Equirectangular projection around the origin latitude: accurate enough for a poster.
 * Cumulative distance uses the haversine formula.
 */
export function toLocal(raw: RawPoint[], origin?: { lat: number; lon: number }): RoutePoint[] {
  const pts = raw.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (pts.length < 10) throw new RouteError('In dit bestand vonden we geen route. Kies een bestand van een activiteit met GPS.');
  const o = origin ?? pts[0]!;
  const lat0 = (o.lat * Math.PI) / 180;
  const lon0 = o.lon;
  const la0 = o.lat;
  const t0 = pts.find((p) => p.time !== null)?.time ?? null;
  const out: RoutePoint[] = [];
  let d = 0;
  let prev: RawPoint | null = null;
  for (const p of pts) {
    if (prev) d += haversine(prev, p);
    const x = (((p.lon - lon0) * Math.PI) / 180) * R * Math.cos(lat0);
    const y = (-(p.lat - la0) * Math.PI) / 180 * R;
    const t = p.time !== null && t0 !== null ? (p.time - t0) / 1000 : null;
    out.push([x, y, p.ele, d, t !== null && t >= 0 ? t : null]);
    prev = p;
  }
  // Times are only usable when present at both ends.
  const hasTime = out[0]![4] !== null && out[out.length - 1]![4] !== null && out[out.length - 1]![4]! > 0;
  if (!hasTime) for (const p of out) p[4] = null;
  if (d < 500) throw new RouteError('Deze route is te kort om er een poster van te maken.');
  return out;
}

export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dp = p2 - p1;
  const dl = ((b.lon - a.lon) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Privacy: drop everything within `trimM` metres (along the route) of the start and the end. */
export function trimRoute(points: RoutePoint[], trimM: number): RoutePoint[] {
  return trimEnds(points, trimM, trimM);
}

/** Privacy per side: `startM` metres at the start, `endM` metres at the end (multi-route posters trim per leg). */
export function trimEnds(points: RoutePoint[], startM: number, endM: number): RoutePoint[] {
  if (startM <= 0 && endM <= 0) return points;
  const first = points[0]![3];
  const total = points[points.length - 1]![3];
  const kept = points.filter((p) => p[3] - first >= startM && p[3] <= total - endM);
  if (kept.length < 2) throw new RouteError('Na het inkorten van start en einde blijft er te weinig route over. Kies een kleinere privacyzone.');
  return kept;
}

/**
 * Ramer–Douglas–Peucker, iterative. Keeps first and last point.
 * Works on x/y, plus elevation × `eleWeight` as a third dimension when that is > 0 (Zone 3).
 */
export function simplify(points: RoutePoint[], tolerance: number, eleWeight = 0): RoutePoint[] {
  if (eleWeight > 0) return simplify3d(points, tolerance, eleWeight);
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const a = points[s]!;
    const b = points[e]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    let maxD = -1;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const p = points[i]!;
      const dist = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
      if (dist > maxD) {
        maxD = dist;
        idx = i;
      }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function simplify3d(points: RoutePoint[], tolerance: number, w: number): RoutePoint[] {
  if (points.length <= 2) return points;
  // Fill missing elevations with the last known value, only for the distance computation.
  let lastE = points.find((p) => p[2] !== null)?.[2] ?? 0;
  const z = points.map((p) => (p[2] === null ? lastE : (lastE = p[2])) * w);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const a = points[s]!;
    const b = points[e]!;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = z[e]! - z[s]!;
    const len2 = ux * ux + uy * uy + uz * uz || 1;
    let maxD = -1;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const p = points[i]!;
      const vx = p[0] - a[0];
      const vy = p[1] - a[1];
      const vz = z[i]! - z[s]!;
      // |v × u| / |u|
      const cx = vy * uz - vz * uy;
      const cy = vz * ux - vx * uz;
      const cz = vx * uy - vy * ux;
      const dist = Math.sqrt((cx * cx + cy * cy + cz * cz) / len2);
      if (dist > maxD) {
        maxD = dist;
        idx = i;
      }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplify (growing tolerance) until at most `maxPoints` remain. Coordinates are not moved or rounded. */
export function simplifyTo(points: RoutePoint[], maxPoints = MAX_POINTS, eleWeight = 0): RoutePoint[] {
  const total = points[points.length - 1]![3] - points[0]![3];
  let tol = Math.max(1, total / 20000);
  let out = simplify(points, tol, eleWeight);
  while (out.length > maxPoints) {
    tol *= 1.6;
    out = simplify(points, tol, eleWeight);
  }
  return out;
}

/** Rounds to 0.1 and moves the origin to the bounding-box corner of all points together. */
export function normalise(points: RoutePoint[]): RoutePoint[] {
  let minX = Infinity;
  let minY = Infinity;
  for (const p of points) {
    if (p[0] < minX) minX = p[0];
    if (p[1] < minY) minY = p[1];
  }
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return points.map((p) => [r1(p[0] - minX), r1(p[1] - minY), p[2] === null ? null : r1(p[2]), r1(p[3]), p[4] === null ? null : r1(p[4])]);
}

/** Simplify until at most MAX_POINTS remain, then round and move the origin to the bounding-box corner. */
export function compact(points: RoutePoint[], maxPoints = MAX_POINTS, eleWeight = 0): RoutePoint[] {
  return normalise(simplifyTo(points, maxPoints, eleWeight));
}

/** Moving average over x/y (not over elevation, distance or time). Used for swim legs: GPS in water zigzags. */
export function smoothXY(points: RoutePoint[], window = 9): RoutePoint[] {
  if (points.length <= 2 || window < 2) return points;
  const h = Math.floor(window / 2);
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return p;
    let sx = 0;
    let sy = 0;
    let c = 0;
    for (let j = Math.max(0, i - h); j <= Math.min(points.length - 1, i + h); j++) {
      sx += points[j]![0];
      sy += points[j]![1];
      c++;
    }
    return [sx / c, sy / c, p[2], p[3], p[4]];
  });
}

export interface ProcessedRoute {
  /** Full-resolution local points, kept in browser memory only (for re-trimming). */
  full: RoutePoint[];
  facts: RouteFacts;
}

export function processRaw(raw: RawPoint[]): ProcessedRoute {
  const full = toLocal(raw);
  const firstTime = raw.find((p) => p.time !== null)?.time ?? null;
  const date = firstTime !== null ? brusselsDate(firstTime) : null;
  return { full, facts: computeFacts(full, date) };
}

/** The only route data that ever leaves the browser: trimmed, simplified, no coordinates. */
export function routeForPoster(full: RoutePoint[], trimM: number, eleWeight = 0): RoutePoint[] {
  return compact(trimRoute(full, trimM), MAX_POINTS, eleWeight);
}

function brusselsDate(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  return parts; // en-CA gives YYYY-MM-DD
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const DAYS = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'];

/** "Zondag 15 maart 2026" */
export function formatDutchDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS[day]} ${d} ${MONTHS[m - 1]} ${y}`;
}

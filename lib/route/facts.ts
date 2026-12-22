import type { PosterSport, RouteFacts, RoutePoint } from '@/lib/poster/types';

/**
 * Computes the facts from a full route (port of stats() in docs/Taper Zone 2.html).
 * Runs in the browser on the complete file, BEFORE trimming for privacy.
 */
export function computeFacts(p: RoutePoint[], startDate: string | null = null): RouteFacts {
  if (p.length < 2) throw new Error('Te weinig punten');
  const last = p[p.length - 1]!;
  const total = last[3];
  const t0 = p[0]![4];
  const tN = last[4];
  const hasT = t0 !== null && tN !== null && tN > 0;

  // Elevation gain with a 2 m hysteresis against GPS noise.
  let gain = 0;
  let anchor: number | null = null;
  let hasE = false;
  const kmGains: number[] = new Array<number>(Math.floor(total / 1000)).fill(0);
  for (const q of p) {
    const e = q[2];
    if (e === null || !Number.isFinite(e)) continue;
    hasE = true;
    if (anchor === null) anchor = e;
    else if (e - anchor > 2) {
      gain += e - anchor;
      const km = Math.max(0, Math.ceil(q[3] / 1000) - 1);
      if (km < kmGains.length) kmGains[km]! += e - anchor;
      anchor = e;
    } else if (e < anchor) anchor = e;
  }

  const steepest = Math.max(0, ...kmGains);
  const hasSteepest = kmGains.length >= 2 && Math.round(steepest) > 0;

  const facts: RouteFacts = {
    distanceM: Math.round(total),
    durationS: hasT ? Math.round(tN! - t0!) : null,
    avgSecPerKm: null,
    isRide: false,
    elevationGainM: hasE ? Math.round(gain) : null,
    kmSplits: [],
    fastestKm: null,
    slowestKm: null,
    steepestKm: hasSteepest ? kmGains.indexOf(steepest) + 1 : null,
    steepestKmGainM: hasSteepest ? Math.round(steepest) : null,
    firstHalfSecPerKm: null,
    secondHalfSecPerKm: null,
    date: startDate,
  };
  if (!hasT) return facts;

  let j = 0;
  const tAt = (dist: number) => {
    while (j < p.length - 1 && p[j + 1]![3] < dist) j++;
    const a = p[j]!;
    const b = p[Math.min(j + 1, p.length - 1)]!;
    const f = b[3] > a[3] ? (dist - a[3]) / (b[3] - a[3]) : 0;
    return a[4]! - t0! + f * (b[4]! - a[4]!);
  };
  let prev = 0;
  for (let k = 1; k * 1000 <= total; k++) {
    const tk = tAt(k * 1000);
    facts.kmSplits.push(Math.round((tk - prev) * 10) / 10);
    prev = tk;
  }
  const duration = tN! - t0!;
  facts.avgSecPerKm = duration / (total / 1000);
  // Faster than 2:30/km on average is not running: treat it as a ride (km/u on the poster).
  facts.isRide = facts.avgSecPerKm < 150;
  if (facts.kmSplits.length >= 2) {
    facts.fastestKm = facts.kmSplits.indexOf(Math.min(...facts.kmSplits)) + 1;
    facts.slowestKm = facts.kmSplits.indexOf(Math.max(...facts.kmSplits)) + 1;
    j = 0;
    const half = tAt(total / 2);
    facts.firstHalfSecPerKm = half / (total / 2000);
    facts.secondHalfSecPerKm = (duration - half) / (total / 2000);
  }
  return facts;
}

/** The chosen sport decides between km/u and min/km; without a choice the estimate from the pace stays. */
export function factsForSport(facts: RouteFacts, sport: PosterSport | null | undefined): RouteFacts {
  return sport ? { ...facts, isRide: sport === 'fietsen' } : facts;
}

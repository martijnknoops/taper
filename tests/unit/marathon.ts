import { demoPosterConfig } from '@/lib/poster/demo-config';
import type { PosterConfig, RoutePoint } from '@/lib/poster/types';
import { computeFacts } from '@/lib/route/facts';

/**
 * Invented marathon (no real person's route): one big loop, start and finish at the same place, with a chosen fastest and
 * slowest km. Stands in for test order TP-2026-00001, where markers 1, 2 and 3 were on top of each other at start/finish.
 */
export function marathon(fastKm: number, slowKm: number, trimmedM = 300): PosterConfig {
  const total = 42195;
  const N = 1400;
  const all: RoutePoint[] = [];
  let t = 0;
  for (let i = 0; i <= N; i++) {
    const a = (2 * Math.PI * i) / N;
    const d = (total * i) / N;
    const km = Math.floor(d / 1000) + 1;
    if (i) t += (total / N / 1000) * (km === fastKm ? 250 : km === slowKm ? 420 : 320);
    const r = 6500 * (1 + 0.15 * Math.sin(3 * a));
    all.push([Math.cos(a) * r * 1.2, Math.sin(a) * r, 30, d, t]);
  }
  const points = all.filter((p) => p[3] >= trimmedM && p[3] <= total - trimmedM);
  return { ...demoPosterConfig('half'), facts: computeFacts(all, null), route: { points, trimmedM, demo: false } };
}

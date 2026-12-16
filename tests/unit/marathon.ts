import { demoPosterConfig } from '@/lib/poster/demo-config';
import type { PosterConfig, RoutePoint } from '@/lib/poster/types';
import { computeFacts } from '@/lib/route/facts';
import { templateStory } from '@/lib/story/template';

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

/**
 * Invented marathon that is clearly taller than wide, with the shape that gave trouble in phase 17 (a small route on a
 * portrait poster). Not the real course of any race.
 */
export function tallMarathon(trimmedM = 300): PosterConfig {
  const total = 42195;
  const N = 1400;
  const shape = Array.from({ length: N + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / N + 0.6;
    const r = 1 + 0.16 * Math.sin(2 * a + 1) + 0.1 * Math.sin(5 * a) + 0.05 * Math.sin(11 * a);
    return [Math.cos(a) * r * 0.62 + 0.12 * Math.sin(3 * a), Math.sin(a) * r * 1.15] as const;
  });
  const steps = shape.map((p, i) => (i ? Math.hypot(p[0] - shape[i - 1]![0], p[1] - shape[i - 1]![1]) : 0));
  const scale = total / steps.reduce((a, b) => a + b, 0);
  let d = 0;
  let t = 0;
  const all: RoutePoint[] = shape.map((p, i) => {
    const step = steps[i]! * scale;
    d += step;
    const km = Math.min(42, Math.floor(d / 1000) + 1);
    t += (step / 1000) * (km === 9 ? 292 : km === 36 ? 371 : 312 + km * 0.6);
    return [p[0] * scale, p[1] * scale, 32 + 9 * Math.sin(i / 70) + 4 * Math.sin(i / 23), i === N ? total : d, t];
  });
  const points = all.filter((p) => p[3] >= trimmedM && p[3] <= total - trimmedM);
  const base = demoPosterConfig('half');
  const facts = computeFacts(all, null);
  return { ...base, sport: 'lopen', facts, texts: { ...base.texts, story: templateStory(facts, 'nuchter', undefined, 'lopen') }, route: { points, trimmedM, demo: false } };
}

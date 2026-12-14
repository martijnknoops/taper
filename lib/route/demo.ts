import type { RoutePoint } from '@/lib/poster/types';

/**
 * Invented example routes (port of makeRoute/ROUTES in docs/Taper Zone 2.html).
 * No real person's route: generated from sine waves.
 */
interface DemoSpec {
  dist: number;
  stretch: number;
  shape: (a: number) => number;
  pace: (km: number) => number;
  ele: (a: number) => number;
}

function makeRoute(o: DemoSpec, n = 900): RoutePoint[] {
  const raw: { x: number; y: number; a: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n;
    const r = o.shape(a);
    raw.push({ x: Math.cos(a) * r * o.stretch, y: Math.sin(a) * r, a });
  }
  let L = 0;
  for (let i = 1; i < raw.length; i++) L += Math.hypot(raw[i]!.x - raw[i - 1]!.x, raw[i]!.y - raw[i - 1]!.y);
  const k = o.dist / L;
  const out: RoutePoint[] = [];
  let d = 0;
  let t = 0;
  raw.forEach((p, i) => {
    if (i) {
      const s = Math.hypot(p.x - raw[i - 1]!.x, p.y - raw[i - 1]!.y) * k;
      d += s;
      t += (s / 1000) * o.pace(d / 1000);
    }
    out.push([round(p.x * k), round(p.y * k), round(o.ele(p.a)), round(d), round(t)]);
  });
  return out;
}

const round = (v: number) => Math.round(v * 10) / 10;

export const DEMO_ROUTES = {
  half: () =>
    makeRoute({
      dist: 21097,
      stretch: 1.55,
      shape: (a) => 1 + 0.26 * Math.sin(3 * a + 0.6) + 0.12 * Math.sin(7 * a + 1.3) + 0.05 * Math.sin(17 * a),
      pace: (km) => 306 - (km > 3 && km < 5 ? 19 : 0) + (km > 15 && km < 17.2 ? 24 : 0) - (km > 19 ? 6 : 0) + 3 * Math.sin(km * 2.1),
      ele: (a) => 32 + 9 * Math.sin(2 * a) + 4 * Math.sin(9 * a),
    }),
  ten: () =>
    makeRoute({
      dist: 10000,
      stretch: 1.2,
      shape: (a) => 1 + 0.32 * Math.sin(2 * a + 1.1) + 0.1 * Math.sin(5 * a + 0.4) + 0.04 * Math.sin(13 * a),
      pace: (km) => 352 + (km > 6 && km < 7.5 ? 18 : 0) - (km > 9 ? 22 : 0) + 4 * Math.sin(km * 1.7),
      ele: (a) => 18 + 5 * Math.sin(3 * a + 0.5),
    }),
  ride: () =>
    makeRoute({
      dist: 112400,
      stretch: 1.35,
      shape: (a) =>
        1 + 0.3 * Math.sin(2 * a + 0.2) + 0.16 * Math.sin(5 * a + 2.1) + 0.07 * Math.sin(11 * a + 0.5) + 0.03 * Math.sin(23 * a),
      pace: (km) => 124 + 26 * Math.max(0, Math.sin((km / 112) * Math.PI * 4 - 0.6)) + 3 * Math.sin(km * 0.9),
      ele: (a) => 140 + 120 * Math.max(0, Math.sin(4 * a - 0.6)) + 25 * Math.sin(9 * a),
    }),
  /** Zone 3 example (phase 11): hills at several scales, so every slice of the profile has its own shape. */
  trail: () =>
    makeRoute(
      {
        dist: 42200,
        stretch: 1.3,
        shape: (a) => 1 + 0.24 * Math.sin(3 * a + 0.9) + 0.1 * Math.sin(7 * a + 0.2) + 0.04 * Math.sin(19 * a),
        pace: (km) => 420 + 60 * Math.sin(km / 3) + 10 * Math.sin(km * 1.9),
        ele: (a) =>
          260 +
          150 * Math.sin(3 * a - 1.2) +
          55 * Math.sin(11 * a + 0.7) +
          28 * Math.abs(Math.sin(37 * a + 0.3)) +
          12 * Math.sin(83 * a + 1.1) +
          6 * Math.sin(171 * a),
      },
      1800,
    ),
};

export type DemoRouteKey = keyof typeof DEMO_ROUTES;

/**
 * Places the numbered markers on the map so that every one stays visible. A marker stays on its real point when there is
 * room; otherwise it moves aside and gets a short line to its real point. Pure and deterministic: preview and print file
 * use the same result.
 */
export interface Placed {
  /** Where the circle is drawn. */
  x: number;
  y: number;
  /** The real point on the route. */
  ax: number;
  ay: number;
  moved: boolean;
}

type P = { x: number; y: number };
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

function distToSegment(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

const ANGLES = 24;
const RINGS = [2.6, 3.2, 3.8, 4.6, 5.6, 7, 9];

/**
 * @param anchors real points, in order of importance (the first one always stays on its point)
 * @param r outer radius of a marker, including its border
 * @param route points of the route: a moved marker preferably does not cover the line
 */
export function placeMarkers(anchors: P[], r: number, box: Box, route: P[] = []): Placed[] {
  const minGap = 2.15 * r;
  const placed: (Placed | null)[] = anchors.map(() => null);
  // First everything that can stay where it is, so a moved marker never pushes another one away.
  anchors.forEach((a, i) => {
    if (placed.every((p) => !p || dist(p, a) >= minGap)) placed[i] = { x: a.x, y: a.y, ax: a.x, ay: a.y, moved: false };
  });
  anchors.forEach((a, i) => {
    if (placed[i]) return;
    const others = placed.filter((p): p is Placed => p !== null);
    let best: P = a;
    let bestCost = Infinity;
    for (const ring of RINGS)
      for (let k = 0; k < ANGLES; k++) {
        const angle = (2 * Math.PI * k) / ANGLES - Math.PI / 2;
        const c = { x: a.x + Math.cos(angle) * ring * r, y: a.y + Math.sin(angle) * ring * r };
        if (c.x - r < box.x || c.x + r > box.x + box.w || c.y - r < box.y || c.y + r > box.y + box.h) continue;
        let cost = ring;
        for (const o of others) {
          const d = dist(c, o);
          if (d < minGap) cost += 1000 + (minGap - d);
          // The real point lies under this marker: keep enough distance to see the line come out from under it.
          else if (dist(a, o) < 1.3 * r && d < 3.2 * r) cost += 20;
          // The line should not run behind another marker, unless that marker lies on (nearly) the same point.
          if (dist(a, o) >= r && distToSegment(o, a, c) < r) cost += 40;
          if (o.moved && distToSegment(c, { x: o.ax, y: o.ay }, o) < r) cost += 40;
        }
        const covers = route.reduce((m, p) => Math.min(m, dist(p, c)), Infinity);
        if (covers < r) cost += 3 * (1 - covers / r) + 1;
        if (cost < bestCost) {
          bestCost = cost;
          best = c;
        }
      }
    placed[i] = { ...best, ax: a.x, ay: a.y, moved: best !== a };
  });
  return placed as Placed[];
}

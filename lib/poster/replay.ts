import { fmtKm, fmtTime } from '@/lib/story/format';

/**
 * Replays the route on a finished poster in the browser (homepage scene). The server sends the ordinary, finished SVG,
 * drawn with `replay: true`; this only hides and shows parts of it. finish() puts everything back exactly as it was, so
 * without JavaScript or with less motion the visitor simply sees the poster.
 */
export interface ReplayFacts {
  distanceM: number;
  durationS: number;
  elevationGainM: number;
}

export interface Replay {
  /** 0 = at the start, 1 = finished. */
  set(progress: number): void;
  finish(): void;
}

const SVG = 'http://www.w3.org/2000/svg';
const num = (el: Element, name: string) => Number(el.getAttribute(name));

export function createReplay(svg: SVGSVGElement, facts: ReplayFacts, accent: { fill: string; border: string }): Replay | null {
  const route = svg.querySelector<SVGGElement>('[data-replay="route"]');
  const lines = route ? Array.from(route.querySelectorAll('line')) : [];
  if (!route || !lines.length) return null;

  // Equal speed over the drawn route: the length up to every piece.
  const ends: number[] = [];
  let length = 0;
  const pieces = lines.map((el) => {
    const p = { el, x1: num(el, 'x1'), y1: num(el, 'y1'), x2: num(el, 'x2'), y2: num(el, 'y2') };
    length += Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
    ends.push(length);
    return p;
  });

  const figures = (
    [
      ['km', (e: number) => fmtKm(facts.distanceM * e)],
      ['tijd', (e: number) => fmtTime(facts.durationS * e)],
      ['hoogte', (e: number) => String(Math.round(facts.elevationGainM * e))],
    ] as const
  ).flatMap(([name, text]) => {
    const el = svg.querySelector(`[data-replay="${name}"]`);
    return el ? [{ el, text, final: el.textContent }] : [];
  });

  // Extra elements, only there while it plays: the pale route still to go, the dot, and the coloured part of the profile.
  const ghost = route.cloneNode(true) as SVGGElement;
  ghost.removeAttribute('data-replay');
  ghost.setAttribute('opacity', '0.16');
  const dot = document.createElementNS(SVG, 'circle');
  for (const [k, v] of Object.entries({ r: '15', fill: accent.fill, stroke: accent.border, 'stroke-width': '5', 'data-replay-dot': '1' })) dot.setAttribute(k, v);
  const profile = svg.querySelector('[data-replay="profiel"]');
  // First and last point are the bottom corners (renderProfile in lib/poster/render.ts).
  const corners = (profile?.getAttribute('points') ?? '').trim().split(/\s+/).map((p) => p.split(',').map(Number) as [number, number]);
  const climbed = document.createElementNS(SVG, 'polygon');
  climbed.setAttribute('fill', accent.fill);
  climbed.setAttribute('opacity', '0.6');

  let shown = pieces.length;
  let playing = false;
  const begin = () => {
    playing = true;
    route.before(ghost);
    route.after(dot);
    if (profile && corners.length > 3) profile.after(climbed);
  };

  return {
    set(progress) {
      if (!playing) begin();
      const e = Math.min(1, Math.max(0, progress));
      const at = e * length;
      let i = ends.findIndex((end) => end >= at);
      if (i < 0) i = pieces.length - 1;
      const p = pieces[i]!;
      const size = ends[i]! - (ends[i - 1] ?? 0);
      const f = size ? (at - (ends[i - 1] ?? 0)) / size : 1;
      dot.setAttribute('cx', String(p.x1 + (p.x2 - p.x1) * f));
      dot.setAttribute('cy', String(p.y1 + (p.y2 - p.y1) * f));
      // Only the pieces that change; the piece the dot is on is not drawn yet.
      for (let k = Math.min(i, shown); k < Math.max(i, shown); k++) pieces[k]!.el.style.display = k < i ? '' : 'none';
      shown = i;
      for (const t of figures) t.el.textContent = t.text(e);
      if (climbed.parentNode) {
        const [x0, bottom] = corners[0]!;
        const x = x0 + (corners.at(-1)![0] - x0) * e;
        const top = corners.slice(1, -1).filter((c) => c[0] <= x);
        climbed.setAttribute('points', [[x0, bottom], ...top, [x, top.at(-1)?.[1] ?? bottom], [x, bottom]].map((c) => c.join(',')).join(' '));
      }
    },
    finish() {
      playing = false;
      for (const el of [ghost, dot, climbed]) el.remove();
      for (const p of pieces) {
        p.el.style.display = '';
        if (!p.el.getAttribute('style')) p.el.removeAttribute('style');
      }
      shown = pieces.length;
      for (const t of figures) t.el.textContent = t.final;
    },
  };
}

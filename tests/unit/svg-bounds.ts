import { textWidth } from '@/lib/poster/render';

/** Boxes of everything drawn on a poster, read from the SVG itself (so independent of the layout code). */
export interface Drawn {
  what: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

type Role = Parameters<typeof textWidth>[1];
const KEYS: Record<string, Role['key']> = {
  'Archivo800': 'archivo800', 'Archivo700': 'archivo700', 'Fraunces700': 'fraunces700', 'Fraunces600': 'fraunces600i',
  'Space700': 'grotesk700', 'Space500': 'grotesk500', 'Inter400': 'inter400', 'Inter700': 'inter700', 'Montserrat700': 'montserrat700',
};
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** `foot`: the boxes of the footer itself; `rest`: everything else, without the paper. */
export function drawn(svg: string): { rest: Drawn[]; foot: Drawn[] } {
  const body = svg.replace(/^<svg[^>]*><rect[^>]*\/>/, '');
  const at = body.indexOf('<g data-foot');
  return { rest: boxes(body.slice(0, at)), foot: boxes(body.slice(at)) };
}

function boxes(part: string): Drawn[] {
  const out: Drawn[] = [];
  for (const m of part.matchAll(/<(text|rect|circle|line|polyline|polygon)\b([^>]*?)\/?>(?:([^<]*)<\/text>)?/g)) {
    const a = Object.fromEntries([...m[2]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1]!, x[2]!]));
    const v = (k: string) => Number(a[k] ?? 0);
    if (m[1] === 'text') {
      const family = unesc(a['font-family']!).match(/TP (\w+)/)![1]!;
      const size = v('font-size');
      const w = textWidth(unesc(m[3] ?? ''), { key: KEYS[family + a['font-weight']]!, family, weight: v('font-weight') }, size, v('letter-spacing'));
      const x = v('x') - (a['text-anchor'] === 'end' ? w : a['text-anchor'] === 'middle' ? w / 2 : 0);
      // Ascender and descender of ordinary text.
      out.push({ what: `tekst "${unesc(m[3] ?? '')}"`, x0: x, y0: v('y') - size * 0.75, x1: x + w, y1: v('y') + size * 0.22 });
    } else if (m[1] === 'rect') out.push({ what: 'rect', x0: v('x'), y0: v('y'), x1: v('x') + v('width'), y1: v('y') + v('height') });
    else if (m[1] === 'circle') {
      const r = v('r') + v('stroke-width') / 2;
      out.push({ what: a['data-marker'] ? 'marker' : 'cirkel', x0: v('cx') - r, y0: v('cy') - r, x1: v('cx') + r, y1: v('cy') + r });
    } else if (m[1] === 'line') out.push({ what: 'lijn', x0: Math.min(v('x1'), v('x2')), y0: Math.min(v('y1'), v('y2')), x1: Math.max(v('x1'), v('x2')), y1: Math.max(v('y1'), v('y2')) });
    else {
      const n = a.points!.split(/[\s,]+/).filter(Boolean).map(Number);
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      out.push({ what: m[1]!, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
    }
  }
  return out;
}

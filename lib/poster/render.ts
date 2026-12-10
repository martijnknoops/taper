import metricsJson from './metrics.json';
import type { PosterConfig, PosterFont, PosterStyle, RoutePoint, Texture } from './types';
import { fmtKm, fmtPace, fmtPer, fmtSpeed, fmtTime } from '@/lib/story/format';

/**
 * THE poster. One pure function that returns a complete SVG document as a string.
 * The editor preview (browser) and the print PDF (server, lib/print/pdf.ts) both use it,
 * so what the customer sees is exactly what gets printed.
 *
 * Coordinates: the poster is 1000 units wide; the height follows the paper format.
 * Only plain SVG features that svg-to-pdfkit supports: no CSS variables, no color-mix, no <pattern>, no filters.
 * Layout ported from the CSS of docs/Taper Zone 2.html (1cqw = 10 units).
 */

type MetricsKey = keyof typeof metricsJson;
const METRICS = metricsJson as Record<MetricsKey, { widths: Record<string, number>; fallback: number }>;

export interface Palette {
  paper: string;
  ink: string;
  line: string;
  fast: string;
  slow: string;
  mark: string;
  markInk: string;
}

export const PALETTES: Record<PosterStyle, Palette> = {
  basis: { paper: '#f6f4ef', ink: '#16213a', line: '#16213a', fast: '#f25c1f', slow: '#c4c8d2', mark: '#f25c1f', markInk: '#ffffff' },
  nachtrit: { paper: '#111a2e', ink: '#eef0f4', line: '#ffc94a', fast: '#ffc94a', slow: '#4e6aa8', mark: '#ffc94a', markInk: '#111a2e' },
  baanronde: { paper: '#2c56b8', ink: '#ffffff', line: '#ffffff', fast: '#ffd23f', slow: '#a9bdf0', mark: '#ffd23f', markInk: '#16213a' },
  bospad: { paper: '#1f3b2d', ink: '#eef3e8', line: '#f2b134', fast: '#f2b134', slow: '#7fa38a', mark: '#f2b134', markInk: '#1f3b2d' },
  ochtendloop: { paper: '#fbe4d6', ink: '#2a1530', line: '#2a1530', fast: '#e0115f', slow: '#eea387', mark: '#e0115f', markInk: '#ffffff' },
};

export const STYLE_INFO: Record<PosterStyle, { label: string; font: Exclude<PosterFont, 'auto'>; texture: Exclude<Texture, 'auto'> }> = {
  basis: { label: 'Basis', font: 'sportief', texture: 'punten' },
  nachtrit: { label: 'Nachtrit', font: 'strak', texture: 'raster' },
  baanronde: { label: 'Baanronde', font: 'sportief', texture: 'leeg' },
  bospad: { label: 'Bospad', font: 'klassiek', texture: 'lijnen' },
  ochtendloop: { label: 'Ochtendloop', font: 'klassiek', texture: 'lijnen' },
};

interface FontRole {
  key: MetricsKey;
  family: string;
  weight: number;
  italic?: boolean;
}

/** SVG font-family names; the PDF maps these to the embedded TTF files. */
export const FAMILIES = {
  archivo: "'TP Archivo Condensed', 'Archivo Narrow', sans-serif",
  fraunces: "'TP Fraunces', Georgia, serif",
  grotesk: "'TP Space Grotesk', sans-serif",
  inter: "'TP Inter', Inter, sans-serif",
  montserrat: "'TP Montserrat', Montserrat, sans-serif",
};

const DISPLAY: Record<Exclude<PosterFont, 'auto'>, { title: FontRole; name: FontRole; msg: FontRole }> = {
  sportief: {
    title: { key: 'archivo800', family: FAMILIES.archivo, weight: 800 },
    name: { key: 'archivo700', family: FAMILIES.archivo, weight: 700 },
    msg: { key: 'archivo700', family: FAMILIES.archivo, weight: 700 },
  },
  klassiek: {
    title: { key: 'fraunces700', family: FAMILIES.fraunces, weight: 700 },
    name: { key: 'fraunces700', family: FAMILIES.fraunces, weight: 700 },
    msg: { key: 'fraunces600i', family: FAMILIES.fraunces, weight: 600, italic: true },
  },
  strak: {
    title: { key: 'grotesk700', family: FAMILIES.grotesk, weight: 700 },
    name: { key: 'grotesk700', family: FAMILIES.grotesk, weight: 700 },
    msg: { key: 'grotesk500', family: FAMILIES.grotesk, weight: 500 },
  },
};
const BODY: FontRole = { key: 'inter400', family: FAMILIES.inter, weight: 400 };
const BODY_BOLD: FontRole = { key: 'inter700', family: FAMILIES.inter, weight: 700 };
const FOOT: FontRole = { key: 'montserrat700', family: FAMILIES.montserrat, weight: 700 };

const LINE_WIDTH = { fijn: 5, normaal: 9, dik: 15 } as const;

// ---------- text helpers ----------

export function textWidth(text: string, role: FontRole, size: number, letterSpacing = 0): number {
  const m = METRICS[role.key];
  let w = 0;
  for (const ch of text) w += m.widths[ch] ?? m.fallback;
  return (w * size) / 1000 + letterSpacing * Math.max(0, [...text].length - 1);
}

/** Greedy word wrap with the real font metrics. Very long words are broken by character. */
export function wrapText(text: string, role: FontRole, size: number, maxWidth: number, maxLines = 50): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, role, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      if (textWidth(word, role, size) <= maxWidth) {
        line = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (textWidth(chunk + ch, role, size) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        line = chunk;
      }
    }
    if (line) lines.push(line);
  }
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1]!.replace(/\s*\S*$/, '') + '…';
    return cut;
  }
  return lines;
}

export function esc(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function textEl(x: number, y: number, s: string, role: FontRole, size: number, fill: string, extra = ''): string {
  return `<text x="${n(x)}" y="${n(y)}" font-family="${esc(role.family)}" font-weight="${role.weight}"${role.italic ? ' font-style="italic"' : ''} font-size="${n(size)}" fill="${fill}"${extra}>${esc(s)}</text>`;
}

const n = (v: number) => (Math.round(v * 10) / 10).toString();

// ---------- colour ----------

function hexToRgb(h: string): [number, number, number] {
  const v = h.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
export function mix(a: string, b: string, f: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  const c = x.map((v, i) => Math.round(v * f + y[i]! * (1 - f)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

// ---------- route helpers ----------

function pointAt(p: RoutePoint[], dist: number): RoutePoint | null {
  if (!p.length || dist < p[0]![3] || dist > p[p.length - 1]![3]) return null;
  return p.find((q) => q[3] >= dist) ?? null;
}

// ---------- main ----------

export interface RenderOptions {
  widthMm: number;
  heightMm: number;
  /** Extra area around the trim line that gets printed and cut off. 0 for screen. */
  bleedMm?: number;
  /** Accessible title for the <svg>. */
  title?: string;
}

export interface PosterLayout {
  width: number;
  height: number;
  mapHeight: number;
  overflow: boolean;
}

export function renderPosterSvg(cfg: PosterConfig, ro: RenderOptions): string {
  return renderPoster(cfg, ro).svg;
}

export function renderPoster(cfg: PosterConfig, ro: RenderOptions): { svg: string; layout: PosterLayout } {
  const o = cfg.options;
  const t = cfg.texts;
  const f = cfg.facts;
  const pal = PALETTES[o.style];
  const fontKind = o.font === 'auto' ? STYLE_INFO[o.style].font : o.font;
  const roles = DISPLAY[fontKind];
  const W = 1000;
  const H = (W * ro.heightMm) / ro.widthMm;
  const bleed = ((ro.bleedMm ?? 0) * W) / ro.widthMm;
  const PT = 70;
  const PS = 70;
  const PB = 50;
  const CW = W - 2 * PS;

  const hasT = f.durationS !== null && f.avgSecPerKm !== null;
  const hasE = f.elevationGainM !== null && cfg.route.points.some((p) => p[2] !== null);

  // ----- measure blocks -----
  const titleSize = fontKind === 'strak' ? 90 : 100;
  const titleLines = wrapText(t.title || ' ', roles.title, titleSize, CW, 3);
  const subLines = t.sub ? wrapText(t.sub, BODY, 31, CW, 2) : [];
  const nameLines = t.name ? wrapText(t.name, roles.name, 40, CW, 1) : [];
  const headH =
    titleLines.length * titleSize * 0.98 + (subLines.length ? 14 + subLines.length * 31 * 1.3 : 0) + (nameLines.length ? 10 + 40 * 1.2 : 0);

  const showProfile = o.profile && hasE;
  const profileH = showProfile ? 70 + 16 : 0;

  const cells: [string, string][] = [];
  if (o.showDist) cells.push([fmtKm(f.distanceM), 'kilometer']);
  if (hasT && o.showTime) cells.push([fmtTime(f.durationS!), 'tijd']);
  if (hasT && o.showPace) cells.push([f.isRide ? fmtSpeed(f.avgSecPerKm!) : fmtPace(f.avgSecPerKm!), f.isRide ? 'km/u gemiddeld' : 'min/km gemiddeld']);
  if (hasE && o.showGain) cells.push([String(f.elevationGainM), 'hoogtemeters']);
  const statSize = fontKind === 'strak' ? 50 : 56;
  const statsH = cells.length ? 4 + 20 + statSize + 8 + 25 * 1.3 : 0;

  const notes: [number, string][] = [];
  if (o.marks) {
    notes.push([1, cfg.route.demo ? t.start || 'Start' : 'Start (privacyzone ingekort)']);
    if (hasT && f.fastestKm && f.slowestKm) {
      notes.push([2, `Snelste km: km ${f.fastestKm}, ${fmtPer(f.isRide, f.kmSplits[f.fastestKm - 1]!)}`]);
      notes.push([3, `Zwaarste km: km ${f.slowestKm}, ${fmtPer(f.isRide, f.kmSplits[f.slowestKm - 1]!)}`]);
    }
  }
  const colW = (CW - 30) / 2;
  const noteText = notes.map(([, s]) => wrapText(s, BODY, 25, colW - 36 - 16, 2));
  const noteRows: number[] = [];
  for (let i = 0; i < noteText.length; i += 2) noteRows.push(Math.max(36, ...[noteText[i], noteText[i + 1]].filter(Boolean).map((l) => l!.length * 25 * 1.3)));
  const notesH = notes.length ? 22 + noteRows.reduce((a, b) => a + b, 0) + (noteRows.length - 1) * 12 : 0;

  const storyLines = o.showStory && t.story ? wrapText(t.story, BODY, 29, CW - 30, 8) : [];
  const storyH = storyLines.length ? 24 + storyLines.length * 29 * 1.4 : 0;
  const msgLines = t.msg ? wrapText(t.msg, roles.msg, 32, CW, 2) : [];
  const msgH = msgLines.length ? 20 + msgLines.length * 32 * 1.2 : 0;
  const footH = 14 + 25;

  const onder = o.titlePos === 'onder';
  const mapMargins = onder ? 14 + 20 : 26 + 14;
  const fixed = PT + PB + headH + profileH + statsH + notesH + storyH + msgH + footH + mapMargins;
  const mapH = Math.max(160, H - fixed);
  const overflow = H - fixed < 160;

  // ----- draw -----
  const parts: string[] = [];
  let y = PT;

  const drawHead = () => {
    for (const line of titleLines) {
      y += titleSize * 0.98;
      parts.push(textEl(PS, y - titleSize * 0.2, line, roles.title, titleSize, pal.ink, ' letter-spacing="-1"'));
    }
    if (subLines.length) {
      y += 14;
      for (const line of subLines) {
        y += 31 * 1.3;
        parts.push(textEl(PS, y - 31 * 0.3, line, BODY, 31, pal.ink, ' opacity="0.8"'));
      }
    }
    if (nameLines.length) {
      y += 10 + 40 * 1.2;
      parts.push(textEl(PS, y - 40 * 0.25, nameLines[0]!, roles.name, 40, pal.ink));
    }
  };

  const drawMap = (top: number) => {
    parts.push(renderMap(cfg, pal, PS, top, CW, mapH));
  };

  if (!onder) {
    drawHead();
    y += 26;
    drawMap(y);
    y += mapH + 14;
  } else {
    drawMap(y);
    y += mapH + 14;
    drawHead();
    y += 20;
  }

  if (showProfile) {
    parts.push(renderProfile(cfg.route.points, pal, PS, y, CW, 70, f.distanceM));
    y += profileH;
  }

  if (cells.length) {
    parts.push(`<rect x="${PS}" y="${n(y)}" width="${CW}" height="4" fill="${pal.ink}"/>`);
    const gap = 30;
    const cellW = (CW - gap * (cells.length - 1)) / cells.length;
    cells.forEach(([v, label], i) => {
      const x = PS + i * (cellW + gap);
      const valueSize = Math.min(statSize, (statSize * (cellW - 6)) / Math.max(1, textWidth(v, roles.title, statSize)));
      parts.push(textEl(x, y + 24 + statSize * 0.8, v, roles.title, valueSize, pal.ink));
      const labelSize = Math.max(16, Math.min(25, (25 * (cellW - 6)) / Math.max(1, textWidth(label, BODY, 25))));
      parts.push(textEl(x, y + 24 + statSize + 8 + 25, label, BODY, labelSize, pal.ink, ' opacity="0.75"'));
    });
    y += statsH;
  }

  if (notes.length) {
    y += 22;
    for (let r = 0; r < noteRows.length; r++) {
      for (let c = 0; c < 2; c++) {
        const idx = r * 2 + c;
        const note = notes[idx];
        if (!note) continue;
        const x = PS + c * (colW + 30);
        parts.push(`<circle cx="${n(x + 18)}" cy="${n(y + 18)}" r="18" fill="${pal.mark}"/>`);
        parts.push(textEl(x + 18, y + 26, String(note[0]), BODY_BOLD, 24, pal.markInk, ' text-anchor="middle"'));
        noteText[idx]!.forEach((line, li) => parts.push(textEl(x + 36 + 16, y + 25 + li * 25 * 1.3, line, BODY, 25, pal.ink)));
      }
      y += noteRows[r]! + 12;
    }
    y -= 12;
  }

  if (storyLines.length) {
    y += 24;
    parts.push(`<rect x="${PS}" y="${n(y)}" width="6" height="${n(storyLines.length * 29 * 1.4)}" fill="${pal.mark}"/>`);
    storyLines.forEach((line, i) => parts.push(textEl(PS + 30, y + (i + 1) * 29 * 1.4 - 29 * 0.4, line, BODY, 29, pal.ink)));
    y += storyLines.length * 29 * 1.4;
  }

  if (msgLines.length) {
    y += 20;
    msgLines.forEach((line, i) => parts.push(textEl(PS, y + (i + 1) * 32 * 1.2 - 32 * 0.25, line, roles.msg, 32, pal.ink)));
    y += msgH - 20;
  }

  // Footer: brand mark at the bottom right, like the test page.
  const footY = H - PB;
  const label = 'TAPER · ZONE 2';
  const lw = textWidth(label, FOOT, 18, 1.4);
  const markW = 22 * 1.24;
  const fx = W - PS - lw;
  parts.push(`<g opacity="0.55">${brandMark(fx - markW - 10, footY - 18, 22, pal.ink)}${textEl(fx, footY, label, FOOT, 18, pal.ink, ' letter-spacing="1.4"')}</g>`);

  const vb = `${n(-bleed)} ${n(-bleed)} ${n(W + 2 * bleed)} ${n(H + 2 * bleed)}`;
  const totalWmm = ro.widthMm + 2 * (ro.bleedMm ?? 0);
  const totalHmm = ro.heightMm + 2 * (ro.bleedMm ?? 0);
  const title = ro.title ?? `Poster: ${t.title}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${n(totalWmm)}mm" height="${n(totalHmm)}mm" role="img" aria-label="${esc(title)}">` +
    `<rect x="${n(-bleed)}" y="${n(-bleed)}" width="${n(W + 2 * bleed)}" height="${n(H + 2 * bleed)}" fill="${pal.paper}"/>` +
    parts.join('') +
    `</svg>`;
  return { svg, layout: { width: W, height: H, mapHeight: mapH, overflow } };
}

/** Three chevrons getting lighter: the Taper mark (docs/logo). Height h. */
function brandMark(x: number, y: number, h: number, fill: string): string {
  const s = h / 100;
  const chevron = 'M0 0 H26 L62 50 L26 100 H0 L36 50 Z';
  return [1, 0.55, 0.25]
    .map(
      (op, i) =>
        `<path d="${chevron}" fill="${fill}" opacity="${op}" transform="translate(${n(x + i * 40 * s)},${n(y)}) matrix(1,0,-0.21,1,${n(21 * s)},0) scale(${Math.round(s * 1000) / 1000})"/>`,
    )
    .join('');
}

function renderTexture(kind: Exclude<Texture, 'auto'>, x: number, y: number, w: number, h: number, ink: string): string {
  const out: string[] = [];
  if (kind === 'punten') {
    for (let yy = y + 2; yy < y + h; yy += 28) for (let xx = x + 2; xx < x + w; xx += 28) out.push(`<circle cx="${n(xx)}" cy="${n(yy)}" r="1.6"/>`);
    return `<g fill="${ink}" opacity="0.18">${out.join('')}</g>`;
  }
  if (kind === 'raster') {
    for (let xx = x; xx <= x + w; xx += 50) out.push(`<line x1="${n(xx)}" y1="${n(y)}" x2="${n(xx)}" y2="${n(y + h)}"/>`);
    for (let yy = y; yy <= y + h; yy += 50) out.push(`<line x1="${n(x)}" y1="${n(yy)}" x2="${n(x + w)}" y2="${n(yy)}"/>`);
    return `<g stroke="${ink}" stroke-width="1" opacity="0.14">${out.join('')}</g>`;
  }
  if (kind === 'lijnen') {
    for (const [cx, cy, count] of [
      [x + w * 0.28, y + h * 0.35, 7],
      [x + w * 0.76, y + h * 0.7, 6],
    ] as const) {
      for (let r = 1; r <= count; r++) {
        let d = '';
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          const rr = r * 34 * (1 + 0.18 * Math.sin(3 * a + r * 0.7) + 0.08 * Math.sin(5 * a + r));
          const px = Math.min(x + w, Math.max(x, cx + Math.cos(a) * rr * 1.3));
          const py = Math.min(y + h, Math.max(y, cy + Math.sin(a) * rr));
          d += (i ? 'L' : 'M') + n(px) + ' ' + n(py);
        }
        out.push(`<path d="${d}Z"/>`);
      }
    }
    return `<g fill="none" stroke="${ink}" stroke-width="1.4" opacity="0.14">${out.join('')}</g>`;
  }
  return '';
}

function renderMap(cfg: PosterConfig, pal: Palette, bx: number, by: number, bw: number, bh: number): string {
  const o = cfg.options;
  const f = cfg.facts;
  const pts = cfg.route.points;
  const tex = o.texture === 'auto' ? STYLE_INFO[o.style].texture : o.texture;
  const out: string[] = [renderTexture(tex, bx, by, bw, bh, pal.ink)];
  if (pts.length < 2) return out.join('');

  const k = bw / 1000; // map units were designed for a 1000-wide map
  const lw = LINE_WIDTH[o.width] * k * 1.0;
  const pad = 30;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const sc = Math.min((bw - 2 * pad) / (x1 - x0 || 1), (bh - 2 * pad) / (y1 - y0 || 1));
  const ox = bx + (bw - (x1 - x0) * sc) / 2;
  const oy = by + (bh - (y1 - y0) * sc) / 2;
  const X = (p: RoutePoint) => ox + (p[0] - x0) * sc;
  const Y = (p: RoutePoint) => oy + (p[1] - y0) * sc;

  let mode = o.colour;
  const hasT = f.durationS !== null && pts.some((p) => p[4] !== null);
  const hasE = pts.some((p) => p[2] !== null);
  if (mode === 'tempo' && !hasT) mode = 'effen';
  if (mode === 'hoogte' && !hasE) mode = 'effen';

  const g: string[] = [];
  if (mode === 'effen') {
    g.push(`<polyline points="${pts.map((p) => `${n(X(p))},${n(Y(p))}`).join(' ')}" stroke="${pal.line}"/>`);
  } else {
    const step = Math.max(1, Math.floor(pts.length / 180));
    const pcs: { a: RoutePoint; b: RoutePoint; v: number }[] = [];
    for (let i = step; i < pts.length; i += step) {
      const a = pts[i - step]!;
      const b = pts[i]!;
      if (mode === 'tempo') {
        const dt = (b[4] ?? 0) - (a[4] ?? 0);
        const dd = b[3] - a[3];
        if (dd > 0 && dt > 0) pcs.push({ a, b, v: -dt / dd });
      } else if (a[2] !== null && b[2] !== null) pcs.push({ a, b, v: (a[2] + b[2]) / 2 });
    }
    const sorted = pcs.map((c) => c.v).sort((u, v) => u - v);
    const lo = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
    const hi = sorted[Math.floor(sorted.length * 0.9)] ?? 1;
    for (const c of pcs) {
      const fr = Math.max(0, Math.min(1, (c.v - lo) / (hi - lo || 1)));
      g.push(`<line x1="${n(X(c.a))}" y1="${n(Y(c.a))}" x2="${n(X(c.b))}" y2="${n(Y(c.b))}" stroke="${mix(pal.fast, pal.slow, fr)}"/>`);
    }
  }
  out.push(`<g fill="none" stroke-width="${n(lw)}" stroke-linecap="round" stroke-linejoin="round">${g.join('')}</g>`);

  if (o.kms) {
    const step = f.distanceM >= 40000 ? 20000 : f.distanceM >= 8000 ? 5000 : 1000;
    for (let d = step; d < f.distanceM - step * 0.3; d += step) {
      const p = pointAt(pts, d);
      if (!p) continue;
      out.push(
        `<circle cx="${n(X(p))}" cy="${n(Y(p))}" r="${n(19 * k)}" fill="${pal.paper}" stroke="${pal.ink}" stroke-width="${n(2.5 * k)}"/>` +
          textEl(X(p), Y(p) + 6 * k, String(d / 1000), BODY_BOLD, 17 * k, pal.ink, ' text-anchor="middle"'),
      );
    }
  }

  if (o.marks) {
    const marks: [number, RoutePoint | null][] = [[1, pts[0]!]];
    if (hasT && f.fastestKm && f.slowestKm)
      marks.push([2, pointAt(pts, (f.fastestKm - 0.5) * 1000)], [3, pointAt(pts, (f.slowestKm - 0.5) * 1000)]);
    for (const [num, p] of marks) {
      if (!p) continue;
      const r = (19 + LINE_WIDTH[o.width] / 3) * k;
      out.push(
        `<circle cx="${n(X(p))}" cy="${n(Y(p))}" r="${n(r)}" fill="${pal.mark}" stroke="${pal.paper}" stroke-width="${n(5 * k)}"/>` +
          textEl(X(p), Y(p) + 7 * k, String(num), BODY_BOLD, 20 * k, pal.markInk, ' text-anchor="middle"'),
      );
    }
  }
  return out.join('');
}

function renderProfile(pts: RoutePoint[], pal: Palette, bx: number, by: number, bw: number, bh: number, total: number): string {
  const ep = pts.filter((p) => p[2] !== null);
  if (ep.length < 2) return '';
  const d0 = pts[0]![3];
  const span = Math.max(1, (pts[pts.length - 1]![3] ?? total) - d0);
  const e = ep.map((p) => p[2]!);
  const e0 = Math.min(...e);
  const e1 = Math.max(...e);
  const st = Math.max(1, Math.floor(ep.length / 300));
  const line = ep
    .filter((_, i) => i % st === 0)
    .map((p) => `${n(bx + ((p[3] - d0) / span) * bw)},${n(by + bh * 0.92 - ((p[2]! - e0) / (e1 - e0 || 1)) * bh * 0.84)}`)
    .join(' ');
  return (
    `<polygon points="${n(bx)},${n(by + bh)} ${line} ${n(bx + bw)},${n(by + bh)}" fill="${pal.ink}" opacity="0.15"/>` +
    `<polyline points="${line}" fill="none" stroke="${pal.ink}" stroke-width="2"/>`
  );
}

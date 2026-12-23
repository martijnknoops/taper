import metricsJson from './metrics.json';
import { collectionOf, zone3Of, ZONE3_LINES, type PosterConfig, type PosterFont, type PosterStyle, type RoutePoint, type Texture, type Zone3Background } from './types';
import { legColours } from './colours';
import { AUTO_PEAK, hasElevation, slices, verticalScale } from './zone3';
import { placeMarkers, type Box } from './markers';
import { sentencePrefixes } from './sentences';
import { cleanPosterText } from './text';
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
  antraciet: { paper: '#2b2d31', ink: '#f2f1ec', line: '#f25c1f', fast: '#f25c1f', slow: '#8a8d93', mark: '#f25c1f', markInk: '#ffffff' },
};

/** Zone 3 (phase 11): Taper house colours, ink with yellow as the accent, on light or dark paper. */
export const ZONE3_PALETTES: Record<Zone3Background, Palette> = {
  licht: { paper: '#f6f4ef', ink: '#16213a', line: '#16213a', fast: '#16213a', slow: '#16213a', mark: '#ffd400', markInk: '#16213a' },
  donker: { paper: '#16213a', ink: '#eef0f4', line: '#eef0f4', fast: '#eef0f4', slow: '#eef0f4', mark: '#ffd400', markInk: '#16213a' },
};

/** The keys are stored in designs and orders and never change; only the labels are shown (phase 15). */
export const STYLE_INFO: Record<PosterStyle, { label: string; font: Exclude<PosterFont, 'auto'>; texture: Exclude<Texture, 'auto'> }> = {
  basis: { label: 'Krijtwit', font: 'sportief', texture: 'punten' },
  nachtrit: { label: 'Nachtblauw', font: 'strak', texture: 'raster' },
  baanronde: { label: 'Kobalt', font: 'sportief', texture: 'leeg' },
  bospad: { label: 'Bosgroen', font: 'klassiek', texture: 'lijnen' },
  ochtendloop: { label: 'Perzik', font: 'klassiek', texture: 'lijnen' },
  antraciet: { label: 'Antraciet', font: 'strak', texture: 'raster' },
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

const replayMark = (ro: RenderOptions, part: 'route' | 'profiel' | 'km' | 'tijd' | 'hoogte') => (ro.replay ? ` data-replay="${part}"` : '');

/** Like pointAt, but a distance in the part that was cut off (privacy zone) gives the nearest visible end of the route. */
function nearestPointAt(p: RoutePoint[], dist: number): RoutePoint {
  if (dist <= p[0]![3]) return p[0]!;
  return pointAt(p, dist) ?? p[p.length - 1]!;
}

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
  /** Only for the comparison sheet (scripts/poster-review.ts); everything else uses MIN_MAP_SHARE. */
  minMapShare?: number;
  /**
   * Only for the replay on the homepage (lib/poster/replay.ts): marks the route, the profile and the figures with
   * `data-replay`. Without it the SVG is exactly the same as before, so editor, PDF and PNG never change.
   */
  replay?: boolean;
}

/**
 * Portrait: the map gets at least this share of the poster height (phase 17). When the texts need more room, they are
 * shortened in a fixed order (see measurePoster). Chosen by Martijn on 16 December 2026 from the
 * comparison sheet (npx tsx scripts/poster-review.ts).
 */
export const MIN_MAP_SHARE = 0.4;
/** Smallest font size of the legend and the notes, in poster units (18 = 5.4 mm or 15 pt on 30 x 40 cm). Normal is 25. */
export const LEGEND_MIN_SIZE = 18;
const LEGEND_SIZE = 25;
/** Height of the elevation profile: normal and lowest. */
export const PROFILE_HEIGHT = 70;
export const PROFILE_MIN_HEIGHT = 40;
/** A title of this many lines or more may get smaller when nothing else helps, down to this share of the normal size. */
export const TITLE_SHRINK_FROM_LINES = 3;
export const TITLE_MIN_SCALE = 0.75;
/** Height of the footer zone above the bottom margin. Nothing else comes here. */
const FOOT_H = 39;
/** Poster margins: top, sides, bottom. */
const PT = 70;
const PS = 70;
const PB = 50;

/** Paper size in mm for a format and orientation (landscape: width and height swapped). */
export function posterSizeMm(format: { widthMm: number; heightMm: number }, orientation: 'staand' | 'liggend' = 'staand'): { widthMm: number; heightMm: number } {
  return orientation === 'liggend' ? { widthMm: format.heightMm, heightMm: format.widthMm } : { widthMm: format.widthMm, heightMm: format.heightMm };
}

export interface PosterLayout {
  width: number;
  height: number;
  mapHeight: number;
  /** Where the map (or the Zone 3 drawing) is. */
  map: Box;
  /** Zone of the footer "TAPER · ZONE 2": nothing else is drawn here. Landscape: at the bottom of the text column. */
  foot: Box;
  /** The texts do not fit, even after shortening: this poster cannot be ordered. */
  overflow: boolean;
  /** What was shortened automatically to make everything fit, in this order. */
  shortened: { story: 'nee' | 'ingekort' | 'weg'; legend: boolean; profile: boolean; title: boolean };
  /** Number of lines per text, to tell the customer what is too long. */
  lines: { title: number; sub: number; name: number; msg: number };
  hasNotes: boolean;
  hasProfile: boolean;
}

export function renderPosterSvg(cfg: PosterConfig, ro: RenderOptions): string {
  return renderPoster(cfg, ro).svg;
}

/**
 * Last safety net: whatever was stored or sent, the poster (preview, PNG and PDF) never gets a character the fonts do not
 * have. Also for orders from before this check.
 */
function withPrintableTexts(cfg: PosterConfig): PosterConfig {
  const t = cfg.texts;
  return {
    ...cfg,
    texts: {
      title: cleanPosterText(t.title),
      sub: cleanPosterText(t.sub),
      name: cleanPosterText(t.name),
      msg: cleanPosterText(t.msg),
      story: cleanPosterText(t.story),
      ...(t.start !== undefined ? { start: cleanPosterText(t.start) } : {}),
    },
    ...(cfg.multi ? { multi: { ...cfg.multi, legs: cfg.multi.legs.map((l) => ({ ...l, name: cleanPosterText(l.name) })) } } : {}),
  };
}

/**
 * Measures all blocks and makes them fit. Too little room (portrait: after the minimum height of the map)? Then, in this
 * order (decided by Martijn, phase 17): (1) the story loses sentences from the end, until nothing is left; (2) the legend and the notes
 * get smaller, down to LEGEND_MIN_SIZE; (3) the elevation profile gets lower, down to PROFILE_MIN_HEIGHT; (4) a title of 3 lines
 * or more gets smaller, down to TITLE_MIN_SCALE. Title, subtitle,
 * name, figures and message always stay complete. Still no room: `overflow`, and ordering is blocked.
 */
function measurePoster(cfg: PosterConfig, ro: RenderOptions) {
  const o = cfg.options;
  const t = cfg.texts;
  const f = cfg.facts;
  const zone3 = collectionOf(cfg) === 'zone3';
  const z3 = zone3Of(cfg);
  const multi = cfg.multi && cfg.multi.legs.length >= 2 ? cfg.multi : null;
  const pal = zone3 ? ZONE3_PALETTES[z3.background] : PALETTES[o.style];
  const fontKind = o.font === 'auto' ? (zone3 ? 'strak' : STYLE_INFO[o.style].font) : o.font;
  const roles = DISPLAY[fontKind];
  // The short side is always 1000 units, so text has the same physical size in portrait and landscape.
  const S = Math.min(ro.widthMm, ro.heightMm);
  const W = (1000 * ro.widthMm) / S;
  const H = (1000 * ro.heightMm) / S;
  const landscape = W > H;
  const bleed = ((ro.bleedMm ?? 0) * 1000) / S;
  const artW = landscape ? Math.round((W - 2 * PS) * 0.58) : W - 2 * PS;
  const colX = landscape ? PS + artW + 56 : PS;
  const CW = landscape ? W - PS - colX : W - 2 * PS;

  const hasT = f.durationS !== null;
  const hasE = f.elevationGainM !== null && cfg.route.points.some((p) => p[2] !== null);
  const legColour = (i: number) => {
    const colours = legColours(pal.paper);
    return colours[i % colours.length]!;
  };

  // ----- measure blocks -----
  const silhouette = zone3 && z3.silhouette;
  const silSize = landscape ? 120 : 150;
  const titleW = silhouette ? CW - silSize - 30 : CW;
  // Smaller title when its longest word would not fit the column: words are never broken in two.
  const baseTitle = (fontKind === 'strak' ? 90 : 100) * (landscape ? 0.8 : 1);
  const longestWord = Math.max(1, ...(t.title || ' ').split(/\s+/).map((w) => textWidth(w, roles.title, baseTitle)));
  const normalTitle = Math.max(40, Math.min(baseTitle, (baseTitle * titleW) / longestWord));
  const subLines = t.sub ? wrapText(t.sub, BODY, 31, titleW) : [];
  const nameLines = t.name ? wrapText(t.name, roles.name, 40, titleW) : [];
  const subAndNameH =
    (subLines.length ? 14 + subLines.length * 31 * 1.3 : 0) + (nameLines.length ? 10 + nameLines.length * 40 * 1.2 : 0);
  const titleAt = (size: number) => {
    const lines = wrapText(t.title || ' ', roles.title, size, titleW);
    const textH = lines.length * size * 0.98 + subAndNameH;
    return { size, lines, headH: silhouette ? Math.max(textH, silSize) : textH };
  };

  const showProfile = !zone3 && !multi && o.profile && hasE;

  // Legend: one entry per leg (not in the grid, where every map has its own label).
  const legendCols = landscape ? 1 : multi && multi.legs.length > 1 ? 2 : 1;
  const legend = multi && !(zone3 === false && multi.layout === 'raster' && multi.kind === 'etappes') ? multi.legs : [];
  const legendRows = Math.ceil(legend.length / legendCols);
  const transitionText = multi && multi.kind === 'onderdelen' ? transitionsLine(multi.transitions) : '';
  // Many legs in the narrow landscape column: a slightly smaller legend.
  const legendBase = landscape && legend.length > 4 ? 21 : LEGEND_SIZE;
  const legendAt = (size: number) => {
    const lf = Math.min(legendBase, size);
    const rowH = lf * 1.55;
    const gap = (22 * lf) / legendBase;
    return { lf, rowH, gap, height: legend.length ? gap + legendRows * rowH + (transitionText ? rowH : 0) : 0 };
  };

  const cells: [string, string][] = [];
  if (o.showDist) cells.push([fmtKm(f.distanceM), 'kilometer']);
  if (hasT && o.showTime) cells.push([fmtTime(f.durationS!), multi && multi.kind === 'onderdelen' && transitionText ? 'tijd, wissels inbegrepen' : 'tijd']);
  if (!multi && hasT && f.avgSecPerKm !== null && o.showPace)
    cells.push([f.isRide ? fmtSpeed(f.avgSecPerKm) : fmtPace(f.avgSecPerKm), f.isRide ? 'km/u gemiddeld' : 'min/km gemiddeld']);
  if (hasE && o.showGain) cells.push([String(f.elevationGainM), 'hoogtemeters']);
  const statSize = fontKind === 'strak' ? 50 : 56;
  const perRow = landscape && cells.length > 3 ? 2 : cells.length;
  const statRows = perRow ? Math.ceil(cells.length / perRow) : 0;
  const statRowH = 20 + statSize + 8 + 25 * 1.3;
  const statsH = cells.length ? 4 + statRows * statRowH + (statRows - 1) * 10 : 0;

  const notes: [number, string][] = [];
  if (!zone3 && !multi && o.marks) {
    notes.push([1, cfg.route.demo ? t.start || 'Start' : 'Start']);
    markedKms(cfg).forEach((m, i) => notes.push([i + 2, m.label]));
  }
  const noteCols = landscape ? 1 : 2;
  const colW = (CW - 30 * (noteCols - 1)) / noteCols;
  const notesAt = (size: number) => {
    const q = size / LEGEND_SIZE;
    const text = notes.map(([, label]) => wrapText(label, BODY, size, colW - 52 * q));
    const rows: number[] = [];
    for (let i = 0; i < text.length; i += noteCols) rows.push(Math.max(36 * q, ...text.slice(i, i + noteCols).map((l) => l.length * size * 1.3)));
    const gap = 22 * q;
    const rowGap = 12 * q;
    return { q, size, text, rows, gap, rowGap, height: notes.length ? gap + rows.reduce((a, b) => a + b, 0) + (rows.length - 1) * rowGap : 0 };
  };

  const msgLines = t.msg ? wrapText(t.msg, roles.msg, 32, CW) : [];
  const msgH = msgLines.length ? 20 + msgLines.length * 32 * 1.2 : 0;
  const storyHeight = (lines: string[]) => (lines.length ? 24 + lines.length * 29 * 1.4 : 0);

  // ----- make it fit -----
  const onder = !landscape && !zone3 && o.titlePos === 'onder';
  const mapGap = landscape ? { above: 26, below: 0 } : onder ? { above: 0, below: 10 + 20 } : { above: 16, below: 10 };
  const minMapH = landscape ? 0 : (ro.minMapShare ?? MIN_MAP_SHARE) * H;
  /** Room for the title block and everything under it (landscape: next to the map). */
  const room = H - PT - PB - FOOT_H - mapGap.above - mapGap.below - minMapH;

  const stories = o.showStory ? sentencePrefixes(t.story).map((x) => wrapText(x, BODY, 29, CW - 30)) : [];
  const steps = [...stories, null].map((_, i) => ({ story: i, size: LEGEND_SIZE, profile: PROFILE_HEIGHT, title: normalTitle }));
  const last = () => steps.at(-1)!;
  if (legend.length || notes.length) for (let size = LEGEND_SIZE - 1; size >= LEGEND_MIN_SIZE; size--) steps.push({ ...last(), size });
  if (showProfile) for (let h = PROFILE_HEIGHT - 5; h >= PROFILE_MIN_HEIGHT; h -= 5) steps.push({ ...last(), profile: h });
  if (titleAt(normalTitle).lines.length >= TITLE_SHRINK_FROM_LINES)
    for (let pct = 98; pct >= 100 * TITLE_MIN_SCALE; pct--) if ((baseTitle * pct) / 100 < normalTitle) steps.push({ ...last(), title: (baseTitle * pct) / 100 });

  const blocksAt = (s: (typeof steps)[number]) =>
    titleAt(s.title).headH +
    (showProfile ? s.profile + 16 : 0) + legendAt(s.size).height + statsH + notesAt(s.size).height + storyHeight(stories[s.story] ?? []) + msgH;
  const fitting = steps.find((s) => blocksAt(s) <= room + 0.01);
  const step = fitting ?? steps.at(-1)!;
  const overflow = !fitting;
  const blocksH = blocksAt(step);
  const { size: titleSize, lines: titleLines, headH } = titleAt(step.title);
  // Without a fit the map gives way, only to keep the preview readable: ordering is blocked then.
  const artH = landscape ? H - PT - PB : Math.max(overflow ? 160 : minMapH, minMapH + room - blocksH);
  const artY = onder || landscape ? PT : PT + headH + mapGap.above;

  const layout: PosterLayout = {
    width: W,
    height: H,
    mapHeight: artH,
    map: { x: PS, y: artY, w: artW, h: artH },
    foot: { x: colX, y: H - PB - FOOT_H, w: CW, h: FOOT_H },
    overflow,
    shortened: {
      story: step.story === 0 || !stories.length ? 'nee' : step.story < stories.length ? 'ingekort' : 'weg',
      legend: step.size < LEGEND_SIZE,
      profile: step.profile < PROFILE_HEIGHT,
      title: step.title < normalTitle,
    },
    lines: { title: t.title ? titleLines.length : 0, sub: subLines.length, name: nameLines.length, msg: msgLines.length },
    hasNotes: notes.length > 0,
    hasProfile: showProfile,
  };
  return {
    pal, roles, W, H, landscape, bleed, artW, artH, colX, CW, zone3, z3, multi, legColour, silhouette, silSize, onder, mapGap,
    titleSize, titleLines, subLines, nameLines, showProfile, profileHeight: step.profile,
    legend, legendCols, legendRows, transitionText, lg: legendAt(step.size),
    cells, statSize, perRow, statRowH, statsH, notes, noteCols, colW, nt: notesAt(step.size),
    storyLines: stories[step.story] ?? [], msgLines, msgH, layout,
  };
}

/** Only the measurements: does this poster fit, and what was shortened? Same numbers as renderPoster(). */
export function posterLayout(cfg: PosterConfig, ro: RenderOptions): PosterLayout {
  return measurePoster(withPrintableTexts(cfg), ro).layout;
}

export function renderPoster(input: PosterConfig, ro: RenderOptions): { svg: string; layout: PosterLayout } {
  const cfg = withPrintableTexts(input);
  const t = cfg.texts;
  const f = cfg.facts;
  const {
    pal, roles, W, H, landscape, bleed, artW, artH, colX, CW, zone3, z3, multi, legColour, silhouette, silSize, onder, mapGap,
    titleSize, titleLines, subLines, nameLines, showProfile, profileHeight,
    legend, legendCols, legendRows, transitionText, lg,
    cells, statSize, perRow, statRowH, statsH, notes, noteCols, colW, nt,
    storyLines, msgLines, msgH, layout,
  } = measurePoster(cfg, ro);

  // ----- draw -----
  const parts: string[] = [];
  let y = PT;

  const drawHead = () => {
    const top = y;
    for (const line of titleLines) {
      y += titleSize * 0.98;
      parts.push(textEl(colX, y - titleSize * 0.2, line, roles.title, titleSize, pal.ink, ' letter-spacing="-1"'));
    }
    if (subLines.length) {
      y += 14;
      for (const line of subLines) {
        y += 31 * 1.3;
        parts.push(textEl(colX, y - 31 * 0.3, line, BODY, 31, pal.ink, ' opacity="0.8"'));
      }
    }
    if (nameLines.length) {
      y += 10;
      for (const line of nameLines) {
        y += 40 * 1.2;
        parts.push(textEl(colX, y - 40 * 0.25, line, roles.name, 40, pal.ink));
      }
    }
    if (silhouette) {
      parts.push(renderSilhouette(cfg, pal, legColour, colX + CW - silSize, top, silSize));
      y = Math.max(y, top + silSize);
    }
  };

  const drawArt = (bx: number, by: number, bw: number, bh: number) => {
    if (zone3) parts.push(z3.style === 'ringen' ? renderRings(cfg, pal, legColour, bx, by, bw, bh) : renderRidges(cfg, pal, legColour, bx, by, bw, bh));
    else if (multi && multi.kind === 'etappes' && multi.layout === 'raster') parts.push(renderGrid(cfg, pal, legColour, bx, by, bw, bh, landscape));
    else if (multi) parts.push(renderMultiMap(cfg, pal, legColour, bx, by, bw, bh));
    else parts.push(renderMap(cfg, pal, bx, by, bw, bh, replayMark(ro, 'route')));
  };

  if (landscape) {
    drawArt(PS, PT, artW, artH);
    drawHead();
    y += mapGap.above;
  } else if (!onder) {
    drawHead();
    y += mapGap.above;
    drawArt(PS, y, artW, artH);
    y += artH + mapGap.below;
  } else {
    drawArt(PS, y, artW, artH);
    y += artH + 10;
    drawHead();
    y += 20;
  }

  if (showProfile) {
    parts.push(renderProfile(cfg.route.points, pal, colX, y, CW, profileHeight, f.distanceM, replayMark(ro, 'profiel')));
    y += profileHeight + 16;
  }

  if (legend.length) {
    const { lf, rowH: legendRowH } = lg;
    y += lg.gap;
    const lw = (CW - 30 * (legendCols - 1)) / legendCols;
    legend.forEach((leg, i) => {
      const x = colX + (i % legendCols) * (lw + 30);
      const ly = y + Math.floor(i / legendCols) * legendRowH;
      const value = `${fmtKm(leg.facts.distanceM)} km${leg.facts.durationS !== null ? ` · ${fmtTime(leg.facts.durationS)}` : ''}`;
      const valueW = textWidth(value, BODY, lf);
      const name = fitText(leg.name || `Deel ${i + 1}`, BODY_BOLD, lf, lw - 40 - valueW - 14);
      parts.push(`<rect x="${n(x)}" y="${n(ly + lf * 0.16)}" width="26" height="10" rx="5" fill="${legColour(i)}"/>`);
      parts.push(textEl(x + 40, ly + lf * 0.72, name, BODY_BOLD, lf, pal.ink));
      parts.push(textEl(x + lw, ly + lf * 0.72, value, BODY, lf, pal.ink, ' text-anchor="end" opacity="0.8"'));
    });
    y += legendRows * legendRowH;
    if (transitionText) {
      parts.push(textEl(colX, y + lf * 0.72, fitText(transitionText, BODY, lf, CW), BODY, lf, pal.ink, ' opacity="0.8"'));
      y += legendRowH;
    }
  }

  if (cells.length) {
    parts.push(`<rect x="${n(colX)}" y="${n(y)}" width="${n(CW)}" height="4" fill="${pal.ink}"/>`);
    const gap = 30;
    const cellW = (CW - gap * (perRow - 1)) / perRow;
    cells.forEach(([v, label], i) => {
      const x = colX + (i % perRow) * (cellW + gap);
      const cy = y + Math.floor(i / perRow) * (statRowH + 10);
      const valueSize = Math.min(statSize, (statSize * (cellW - 6)) / Math.max(1, textWidth(v, roles.title, statSize)));
      const part = ({ kilometer: 'km', tijd: 'tijd', hoogtemeters: 'hoogte' } as Record<string, 'km' | 'tijd' | 'hoogte' | undefined>)[label];
      parts.push(textEl(x, cy + 24 + statSize * 0.8, v, roles.title, valueSize, pal.ink, part ? replayMark(ro, part) : ''));
      const labelSize = Math.max(16, Math.min(25, (25 * (cellW - 6)) / Math.max(1, textWidth(label, BODY, 25))));
      parts.push(textEl(x, cy + 24 + statSize + 8 + 25, label, BODY, labelSize, pal.ink, ' opacity="0.75"'));
    });
    y += statsH;
  }

  if (notes.length) {
    const { q, size, rows } = nt;
    y += nt.gap;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < noteCols; c++) {
        const idx = r * noteCols + c;
        const note = notes[idx];
        if (!note) continue;
        const x = colX + c * (colW + 30);
        parts.push(`<circle cx="${n(x + 18 * q)}" cy="${n(y + 18 * q)}" r="${n(18 * q)}" fill="${pal.mark}"/>`);
        parts.push(textEl(x + 18 * q, y + 26 * q, String(note[0]), BODY_BOLD, 24 * q, pal.markInk, ' text-anchor="middle"'));
        nt.text[idx]!.forEach((line, li) => parts.push(textEl(x + 52 * q, y + size + li * size * 1.3, line, BODY, size, pal.ink)));
      }
      y += rows[r]! + nt.rowGap;
    }
    y -= nt.rowGap;
  }

  if (storyLines.length) {
    y += 24;
    parts.push(`<rect x="${n(colX)}" y="${n(y)}" width="6" height="${n(storyLines.length * 29 * 1.4)}" fill="${pal.mark}"/>`);
    storyLines.forEach((line, i) => parts.push(textEl(colX + 30, y + (i + 1) * 29 * 1.4 - 29 * 0.4, line, BODY, 29, pal.ink)));
    y += storyLines.length * 29 * 1.4;
  }

  if (msgLines.length) {
    y += 20;
    msgLines.forEach((line, i) => parts.push(textEl(colX, y + (i + 1) * 32 * 1.2 - 32 * 0.25, line, roles.msg, 32, pal.ink)));
    y += msgH - 20;
  }

  // Footer: brand mark at the bottom right, like the test page.
  const footY = H - PB;
  const label = zone3 ? 'TAPER · ZONE 3' : 'TAPER · ZONE 2';
  const lw = textWidth(label, FOOT, 18, 1.4);
  const markW = 22 * 1.24;
  const fx = W - PS - lw;
  parts.push(`<g data-foot="1" opacity="0.55">${brandMark(fx - markW - 10, footY - 18, 22, pal.ink)}${textEl(fx, footY, label, FOOT, 18, pal.ink, ' letter-spacing="1.4"')}</g>`);

  const vb = `${n(-bleed)} ${n(-bleed)} ${n(W + 2 * bleed)} ${n(H + 2 * bleed)}`;
  const totalWmm = ro.widthMm + 2 * (ro.bleedMm ?? 0);
  const totalHmm = ro.heightMm + 2 * (ro.bleedMm ?? 0);
  const title = ro.title ?? `Poster: ${t.title}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${n(totalWmm)}mm" height="${n(totalHmm)}mm" role="img" aria-label="${esc(title)}">` +
    `<rect x="${n(-bleed)}" y="${n(-bleed)}" width="${n(W + 2 * bleed)}" height="${n(H + 2 * bleed)}" fill="${pal.paper}"/>` +
    parts.join('') +
    `</svg>`;
  return { svg, layout };
}

/**
 * The kilometres with a number on the map and in the legend (2, 3, …; 1 is the start). A walk has no fastest km, and its
 * hardest km is the one with the most climbing, not the slowest (that is often just a break).
 */
function markedKms(cfg: PosterConfig): { km: number; label: string }[] {
  const f = cfg.facts;
  if (cfg.sport === 'wandelen')
    return f.steepestKm && f.steepestKmGainM ? [{ km: f.steepestKm, label: `Zwaarste km: km ${f.steepestKm}, ${f.steepestKmGainM} hoogtemeters` }] : [];
  if (f.durationS === null || !f.fastestKm || !f.slowestKm) return [];
  return [
    { km: f.fastestKm, label: `Snelste km: km ${f.fastestKm}, ${fmtPer(f.isRide, f.kmSplits[f.fastestKm - 1]!)}` },
    { km: f.slowestKm, label: `Zwaarste km: km ${f.slowestKm}, ${fmtPer(f.isRide, f.kmSplits[f.slowestKm - 1]!)}` },
  ];
}

/** "Wissels: T1 3:05 · T2 1:40" (only the known ones; empty when none is known). */
export function transitionsLine(transitions: (number | null)[]): string {
  const known = transitions.map((s, i) => (s === null ? null : `T${i + 1} ${fmtTime(s)}`)).filter(Boolean);
  return known.length ? `Wissels: ${known.join(' · ')}` : '';
}

/** Cuts a text with "…" so it fits `maxWidth`. */
function fitText(s: string, role: FontRole, size: number, maxWidth: number): string {
  if (textWidth(s, role, size) <= maxWidth) return s;
  let out = s;
  while (out.length > 1 && textWidth(out + '…', role, size) > maxWidth) out = out.slice(0, -1);
  return out.trimEnd() + '…';
}

/** Space between the route and the edge of the map: just enough for the line and for a marker on the outermost point. */
const mapPad = (lineWidth: number, markerRadius: number) => Math.max(lineWidth / 2, markerRadius) + 2;

/** Fits points into a box (keeping proportions). */
function fitter(pts: RoutePoint[], bx: number, by: number, bw: number, bh: number, pad: number) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p[0] < x0) x0 = p[0];
    if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[1] > y1) y1 = p[1];
  }
  const sc = Math.min((bw - 2 * pad) / (x1 - x0 || 1), (bh - 2 * pad) / (y1 - y0 || 1));
  const ox = bx + (bw - (x1 - x0) * sc) / 2;
  const oy = by + (bh - (y1 - y0) * sc) / 2;
  return { X: (p: RoutePoint) => ox + (p[0] - x0) * sc, Y: (p: RoutePoint) => oy + (p[1] - y0) * sc };
}

const legPoints = (cfg: PosterConfig, i: number) => {
  const leg = cfg.multi!.legs[i]!;
  return cfg.route.points.slice(leg.from, leg.to);
};

/** Zone 2, several legs on one map, each in its own colour. Numbered markers at the start of every leg. */
function renderMultiMap(cfg: PosterConfig, pal: Palette, colour: (i: number) => string, bx: number, by: number, bw: number, bh: number): string {
  const o = cfg.options;
  const tex = o.texture === 'auto' ? STYLE_INFO[o.style].texture : o.texture;
  const out: string[] = [renderTexture(tex, bx, by, bw, bh, pal.ink)];
  const pts = cfg.route.points;
  if (pts.length < 2) return out.join('');
  const k = bw / 1000;
  const size = { r: (17 + LINE_WIDTH[o.width] / 3) * k, border: 4 * k, font: 18 * k };
  const lw = LINE_WIDTH[o.width] * k;
  const { X, Y } = fitter(pts, bx, by, bw, bh, mapPad(lw, o.marks ? size.r + size.border / 2 : 0));
  const lines = cfg.multi!.legs.map(
    (_, i) => `<polyline points="${legPoints(cfg, i)
      .map((p) => `${n(X(p))},${n(Y(p))}`)
      .join(' ')}" stroke="${colour(i)}"/>`,
  );
  out.push(`<g fill="none" stroke-width="${n(lw)}" stroke-linecap="round" stroke-linejoin="round">${lines.join('')}</g>`);
  if (o.marks)
    out.push(
      renderMarkers(
        cfg.multi!.legs.map((leg, i) => ({ num: i + 1, x: X(pts[leg.from]!), y: Y(pts[leg.from]!), fill: colour(i), ink: pal.paper })),
        size,
        pal,
        { x: bx, y: by, w: bw, h: bh },
        pts.map((p) => ({ x: X(p), y: Y(p) })),
      ),
    );
  return `<g data-multi="kaart" data-legs="${cfg.multi!.legs.length}">${out.join('')}</g>`;
}

interface Marker {
  num: number;
  x: number;
  y: number;
  fill: string;
  ink: string;
}

/** Numbered circles on the map. Overlapping ones are moved apart, with a line and a small dot at the real point. */
function renderMarkers(marks: Marker[], size: { r: number; border: number; font: number }, pal: Palette, box: Box, route: { x: number; y: number }[]): string {
  const placed = placeMarkers(marks, size.r + size.border / 2, box, route);
  const lines: string[] = [];
  const circles: string[] = [];
  placed.forEach((p, i) => {
    const m = marks[i]!;
    if (p.moved) {
      const line = `x1="${n(p.ax)}" y1="${n(p.ay)}" x2="${n(p.x)}" y2="${n(p.y)}" stroke-linecap="round"`;
      lines.push(
        `<line ${line} stroke="${pal.paper}" stroke-width="${n(size.r * 0.42)}"/><line data-marker-line="${m.num}" ${line} stroke="${pal.ink}" stroke-width="${n(size.r * 0.16)}"/>` +
          `<circle cx="${n(p.ax)}" cy="${n(p.ay)}" r="${n(size.r * 0.28)}" fill="${pal.ink}" stroke="${pal.paper}" stroke-width="${n(size.r * 0.12)}"/>`,
      );
    }
    circles.push(
      `<circle data-marker="${m.num}" cx="${n(p.x)}" cy="${n(p.y)}" r="${n(size.r)}" fill="${m.fill}" stroke="${pal.paper}" stroke-width="${n(size.border)}"/>` +
        textEl(p.x, p.y + size.font * 0.35, String(m.num), BODY_BOLD, size.font, m.ink, ' text-anchor="middle"'),
    );
  });
  return lines.join('') + circles.join('');
}

/** Zone 2, stages in a grid: one small map per stage, each with its own scale, colour and label. */
function renderGrid(cfg: PosterConfig, pal: Palette, colour: (i: number) => string, bx: number, by: number, bw: number, bh: number, landscape: boolean): string {
  const o = cfg.options;
  const legs = cfg.multi!.legs;
  const count = legs.length;
  // 9 legs (the maximum since 21 December 2026): 3 × 3 in both orientations, never 4 + 4 + 1.
  const cols = landscape ? (count <= 3 ? count : count <= 6 || count === 9 ? 3 : 4) : count <= 2 ? count : count <= 6 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const gap = 24;
  const cw = (bw - gap * (cols - 1)) / cols;
  const ch = (bh - gap * (rows - 1)) / rows;
  const labelH = 64;
  const lw = LINE_WIDTH[o.width] * 0.6;
  const out: string[] = [];
  legs.forEach((leg, i) => {
    const cx = bx + (i % cols) * (cw + gap);
    const cy = by + Math.floor(i / cols) * (ch + gap);
    const pts = legPoints(cfg, i);
    out.push(`<rect x="${n(cx)}" y="${n(cy)}" width="${n(cw)}" height="${n(ch - labelH)}" fill="${pal.ink}" opacity="0.05"/>`);
    const { X, Y } = fitter(pts, cx, cy, cw, ch - labelH, 16);
    out.push(
      `<polyline points="${pts.map((p) => `${n(X(p))},${n(Y(p))}`).join(' ')}" fill="none" stroke="${colour(i)}" stroke-width="${n(lw)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
    const value = `${fmtKm(leg.facts.distanceM)} km${leg.facts.durationS !== null ? ` · ${fmtTime(leg.facts.durationS)}` : ''}`;
    out.push(`<rect x="${n(cx)}" y="${n(cy + ch - labelH + 12)}" width="18" height="8" rx="4" fill="${colour(i)}"/>`);
    out.push(textEl(cx + 26, cy + ch - labelH + 22, fitText(leg.name || `Etappe ${i + 1}`, BODY_BOLD, 22, cw - 26), BODY_BOLD, 22, pal.ink));
    out.push(textEl(cx, cy + ch - labelH + 52, fitText(value, BODY, 21, cw), BODY, 21, pal.ink, ' opacity="0.8"'));
  });
  return `<g data-multi="raster" data-legs="${cfg.multi!.legs.length}">${out.join('')}</g>`;
}

/** Small outline of the whole route (Zone 3 option), in the line colour or per leg. */
function renderSilhouette(cfg: PosterConfig, pal: Palette, colour: (i: number) => string, bx: number, by: number, size: number): string {
  const pts = cfg.route.points;
  if (pts.length < 2) return '';
  const { X, Y } = fitter(pts, bx, by, size, size, 6);
  const line = (list: RoutePoint[], c: string) =>
    `<polyline points="${list.map((p) => `${n(X(p))},${n(Y(p))}`).join(' ')}" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (cfg.multi) return cfg.multi.legs.map((_, i) => line(legPoints(cfg, i), colour(i))).join('');
  return line(pts, pal.line);
}

function zone3Slices(cfg: PosterConfig) {
  const z3 = zone3Of(cfg);
  const count = Math.round(Math.min(ZONE3_LINES.max, Math.max(ZONE3_LINES.min, z3.lines)));
  return { z3, list: slices(cfg.route.points, count, cfg.multi?.legs ?? []) };
}

/**
 * Zone 3, stacked lines: from top (start) to bottom (finish). Each line is filled with the paper colour underneath,
 * drawn top to bottom, so every line hides what lies "behind" it: a landscape.
 */
function renderRidges(cfg: PosterConfig, pal: Palette, colour: (i: number) => string, bx: number, by: number, bw: number, bh: number): string {
  if (!hasElevation(cfg.route.points)) return '';
  const { z3, list } = zone3Slices(cfg);
  const count = list.length;
  const spacing = bh / (count - 1 + AUTO_PEAK + 0.5);
  const sc = verticalScale(list, spacing, z3.gain);
  const sw = Math.min(4, Math.max(1.3, spacing * 0.16));
  const out: string[] = [];
  const multi = !!cfg.multi;
  list.forEach((s, i) => {
    const base = by + (AUTO_PEAK + 0.5) * spacing + i * spacing;
    const m = s.values.length;
    let d = '';
    s.values.forEach((v, kIdx) => {
      const x = bx + (bw * kIdx) / (m - 1);
      const yy = Math.max(by, base - (v - s.min) * sc.unitsPerM);
      d += `${kIdx ? 'L' : 'M'}${n(x)} ${n(yy)}`;
    });
    const stroke = multi ? colour(s.leg) : pal.line;
    out.push(`<path d="${d}L${n(bx + bw)} ${n(base)}L${n(bx)} ${n(base)}Z" fill="${pal.paper}"/>`);
    out.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(sw)}" stroke-linejoin="round" stroke-linecap="butt"/>`);
  });
  // Start (top left) and finish (bottom right) in the accent colour.
  const first = by + (AUTO_PEAK + 0.5) * spacing;
  const lastBase = first + (count - 1) * spacing;
  const y0 = Math.max(by, first - (list[0]!.values[0]! - list[0]!.min) * sc.unitsPerM);
  const lastVals = list[count - 1]!.values;
  const y1 = Math.max(by, lastBase - (lastVals[lastVals.length - 1]! - list[count - 1]!.min) * sc.unitsPerM);
  out.push(accentDot(bx, y0, pal), accentDot(bx + bw, y1, pal));
  return `<g data-zone3="lijnen" data-lines="${count}" data-units-per-m="${Math.round(sc.unitsPerM * 1e4) / 1e4}">${out.join('')}</g>`;
}

/**
 * Zone 3, rings: the same slices as concentric rings around a centre, start inside and finish outside. Drawn from the
 * outside in, each filled with the paper colour, so inner rings lie on top: a fingerprint of the ride.
 */
function renderRings(cfg: PosterConfig, pal: Palette, colour: (i: number) => string, bx: number, by: number, bw: number, bh: number): string {
  if (!hasElevation(cfg.route.points)) return '';
  const { z3, list } = zone3Slices(cfg);
  const count = list.length;
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const R = Math.min(bw, bh) / 2;
  const r0 = R * 0.16;
  const spacing = (R - r0) / (count - 1 + AUTO_PEAK);
  const sc = verticalScale(list, spacing, z3.gain);
  const sw = Math.min(3.5, Math.max(1.1, spacing * 0.2));
  const multi = !!cfg.multi;
  const radius = (i: number, v: number) => Math.min(R, r0 + i * spacing + (v - list[i]!.min) * sc.unitsPerM);
  const point = (i: number, v: number, kIdx: number, m: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * kIdx) / m;
    const r = radius(i, v);
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  };
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const s = list[i]!;
    const m = s.values.length;
    let d = '';
    s.values.forEach((v, kIdx) => {
      const [x, yy] = point(i, v, kIdx, m);
      d += `${kIdx ? 'L' : 'M'}${n(x)} ${n(yy)}`;
    });
    const stroke = multi ? colour(s.leg) : pal.line;
    out.push(`<path d="${d}Z" fill="${pal.paper}" stroke="${stroke}" stroke-width="${n(sw)}" stroke-linejoin="round"/>`);
  }
  const [sx, sy] = point(0, list[0]!.values[0]!, 0, list[0]!.values.length);
  const lastVals = list[count - 1]!.values;
  const [fx, fy] = point(count - 1, lastVals[lastVals.length - 1]!, lastVals.length - 1, lastVals.length);
  out.push(accentDot(sx, sy, pal), accentDot(fx, fy, pal));
  return `<g data-zone3="ringen" data-lines="${count}" data-units-per-m="${Math.round(sc.unitsPerM * 1e4) / 1e4}">${out.join('')}</g>`;
}

function accentDot(x: number, y: number, pal: Palette): string {
  return `<circle cx="${n(x)}" cy="${n(y)}" r="8" fill="${pal.mark}" stroke="${pal.markInk}" stroke-width="2"/>`;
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

function renderMap(cfg: PosterConfig, pal: Palette, bx: number, by: number, bw: number, bh: number, mark: string): string {
  const o = cfg.options;
  const f = cfg.facts;
  const pts = cfg.route.points;
  const tex = o.texture === 'auto' ? STYLE_INFO[o.style].texture : o.texture;
  const out: string[] = [renderTexture(tex, bx, by, bw, bh, pal.ink)];
  if (pts.length < 2) return out.join('');

  const k = bw / 1000; // map units were designed for a 1000-wide map
  const lw = LINE_WIDTH[o.width] * k * 1.0;
  const size = { r: (19 + LINE_WIDTH[o.width] / 3) * k, border: 5 * k, font: 20 * k };
  const { X, Y } = fitter(pts, bx, by, bw, bh, mapPad(lw, Math.max(o.marks ? size.r + size.border / 2 : 0, o.kms ? 21 * k : 0)));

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
  out.push(`<g fill="none" stroke-width="${n(lw)}" stroke-linecap="round" stroke-linejoin="round"${mark}>${g.join('')}</g>`);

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
    const marks: [number, RoutePoint][] = [[1, pts[0]!]];
    markedKms(cfg).forEach((m, i) => marks.push([i + 2, nearestPointAt(pts, (m.km - 0.5) * 1000)]));
    out.push(
      renderMarkers(
        marks.map(([num, p]) => ({ num, x: X(p), y: Y(p), fill: pal.mark, ink: pal.markInk })),
        size,
        pal,
        { x: bx, y: by, w: bw, h: bh },
        pts.map((p) => ({ x: X(p), y: Y(p) })),
      ),
    );
  }
  return out.join('');
}

function renderProfile(pts: RoutePoint[], pal: Palette, bx: number, by: number, bw: number, bh: number, total: number, mark: string): string {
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
    `<polygon points="${n(bx)},${n(by + bh)} ${line} ${n(bx + bw)},${n(by + bh)}" fill="${pal.ink}" opacity="0.15"${mark}/>` +
    `<polyline points="${line}" fill="none" stroke="${pal.ink}" stroke-width="2"/>`
  );
}

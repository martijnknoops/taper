import { RouteError, type FileSport, type ParsedFile, type RawPoint } from './types';

/**
 * Minimal GPX reader without DOM: works the same in the browser and in tests.
 * Reads <trkpt> (or <rtept> when there is no track) with lat/lon, <ele> and <time>.
 * GPX 1.1 spec: https://www.topografix.com/GPX/1/1/
 */
const POINT_RE = /<(?:\w+:)?(trkpt|rtept)\b([^>]*?)(\/>|>([\s\S]*?)<\/(?:\w+:)?\1>)/g;
const ATTR_RE = (name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`);
const CHILD_RE = (name: string) => new RegExp(`<(?:\\w+:)?${name}>\\s*([^<]*?)\\s*</(?:\\w+:)?${name}>`);

export function parseGpx(text: string): ParsedFile {
  if (!/<(?:\w+:)?gpx\b/.test(text)) throw new RouteError('Dit is geen GPX-bestand.');
  const trk: RawPoint[] = [];
  const rte: RawPoint[] = [];
  for (const m of text.matchAll(POINT_RE)) {
    const attrs = m[2] ?? '';
    const lat = Number(attrs.match(ATTR_RE('lat'))?.[1]);
    const lon = Number(attrs.match(ATTR_RE('lon'))?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const body = m[4] ?? '';
    const eleRaw = body.match(CHILD_RE('ele'))?.[1];
    const timeRaw = body.match(CHILD_RE('time'))?.[1];
    const ele = eleRaw !== undefined && eleRaw !== '' && Number.isFinite(Number(eleRaw)) ? Number(eleRaw) : null;
    const t = timeRaw ? Date.parse(timeRaw) : NaN;
    (m[1] === 'trkpt' ? trk : rte).push({ lat, lon, ele, time: Number.isFinite(t) ? t : null });
  }
  const points = trk.length ? trk : rte;
  const nameMatch = text.match(/<(?:\w+:)?trk\b[\s\S]*?<(?:\w+:)?name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/(?:\w+:)?name>/);
  const typeMatch = text.match(/<(?:\w+:)?type>\s*([^<]+?)\s*<\/(?:\w+:)?type>/);
  return { points, name: decodeEntities(nameMatch?.[1]?.trim() ?? ''), sport: gpxSport(typeMatch?.[1] ?? '') };
}

/** Free text in GPX ("running", "hiking", "Wandelen"). Walking first: "wandelloop" is a walk. null = not recognised. */
export function gpxSport(raw: string): FileSport | null {
  const type = raw.toLowerCase();
  if (/walk|hik(e|ing)|wandel/.test(type)) return 'walk';
  return /run|loop|hardlo/.test(type) ? 'run' : /bik|cycl|ride|fiets/.test(type) ? 'ride' : /swim|zwem/.test(type) ? 'swim' : null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .slice(0, 80);
}

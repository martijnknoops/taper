import { RouteError, type FileSport, type ParsedFile, type ParsedLeg, type RawPoint } from './types';

/**
 * FIT reader using the open-source fit-file-parser (MIT): https://github.com/jimmykane/fit-parser
 * Runs in the browser; the file never leaves the device.
 *
 * Multisport (phase 11): a triathlon recorded as one activity has one `session` message per leg, with a separate
 * session with sport "transition" for every change-over (FIT profile, enum `sport`: 3 = transition; session fields
 * `start_time`, `total_elapsed_time` (includes pauses), `sport`, `sub_sport`; `activity.num_sessions`).
 * Source: the official Garmin FIT SDK, Profile (package @garmin/fitsdk, src/profile.js); the page
 * https://developer.garmin.com/fit/cookbook/multisport-activities/ was not reachable from the build container.
 * The records are split per leg by the time window of each session; transition sessions are skipped.
 */
export async function parseFit(data: ArrayBuffer): Promise<ParsedFile> {
  const { default: FitParser } = await import('fit-file-parser');
  const parser = new FitParser({ force: true, speedUnit: 'km/h', lengthUnit: 'm', elapsedRecordField: false, mode: 'list' });
  let result: Record<string, unknown>;
  try {
    result = (await parser.parseAsync(data)) as unknown as Record<string, unknown>;
  } catch {
    throw new RouteError('Dit FIT-bestand konden we niet lezen.');
  }
  const records = (result.records ?? []) as Record<string, unknown>[];
  const points: RawPoint[] = [];
  for (const r of records) {
    const lat = Number(r.position_lat);
    const lon = Number(r.position_long);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) continue;
    const altRaw = r.enhanced_altitude ?? r.altitude;
    const alt = altRaw === undefined || altRaw === null ? null : Number(altRaw);
    points.push({ lat, lon, ele: alt !== null && Number.isFinite(alt) ? alt : null, time: toMs(r.timestamp) });
  }
  const sessions = (result.sessions ?? []) as Record<string, unknown>[];
  const sportRaw = String(sessions[0]?.sport ?? (result.sports as Record<string, unknown>[] | undefined)?.[0]?.sport ?? '');
  const legs = splitSessions(points, sessions);
  // This reader takes no title from a FIT file. If that changes: clean it with cleanPosterText (lib/poster/text.ts).
  return { points, name: '', sport: fitSport(sportRaw), ...(legs ? { legs } : {}) };
}

export function fitSport(raw: string): FileSport | null {
  const s = raw.toLowerCase();
  // FIT profile, enum `sport`: 11 = walking, 17 = hiking.
  if (s.includes('walk') || s.includes('hik')) return 'walk';
  return s.includes('run') ? 'run' : s.includes('cycl') || s.includes('bik') ? 'ride' : s.includes('swim') ? 'swim' : null;
}

function toMs(v: unknown): number | null {
  const t = v instanceof Date ? v.getTime() : typeof v === 'string' ? Date.parse(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(t) ? t : null;
}

/** Legs of a multisport file, or null when the file has fewer than two real (non-transition) sessions with GPS. */
export function splitSessions(points: RawPoint[], sessions: Record<string, unknown>[]): ParsedLeg[] | null {
  const real = sessions
    .map((s) => {
      const start = toMs(s.start_time);
      const elapsed = Number(s.total_elapsed_time);
      const sport = String(s.sport ?? '').toLowerCase();
      return { start, end: start !== null && Number.isFinite(elapsed) ? start + elapsed * 1000 : null, sport };
    })
    .filter((s) => s.sport !== 'transition' && s.start !== null && s.end !== null)
    .sort((a, b) => a.start! - b.start!);
  if (real.length < 2) return null;
  const legs: ParsedLeg[] = real.map((s) => ({ sport: fitSport(s.sport), points: points.filter((p) => p.time !== null && p.time >= s.start! && p.time <= s.end!) }));
  const withGps = legs.filter((l) => l.points.length >= 10);
  return withGps.length >= 2 ? withGps : null;
}

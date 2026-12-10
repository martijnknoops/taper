import { RouteError, type ParsedFile, type RawPoint } from './types';

/**
 * FIT reader using the open-source fit-file-parser (MIT): https://github.com/jimmykane/fit-parser
 * Runs in the browser; the file never leaves the device.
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
    const ts = r.timestamp instanceof Date ? r.timestamp.getTime() : typeof r.timestamp === 'string' ? Date.parse(r.timestamp) : NaN;
    points.push({ lat, lon, ele: alt !== null && Number.isFinite(alt) ? alt : null, time: Number.isFinite(ts) ? ts : null });
  }
  const sessions = (result.sessions ?? []) as Record<string, unknown>[];
  const sportRaw = String(sessions[0]?.sport ?? (result.sports as Record<string, unknown>[] | undefined)?.[0]?.sport ?? '').toLowerCase();
  const sport = sportRaw.includes('run') ? 'run' : sportRaw.includes('cycl') ? 'ride' : sportRaw.includes('swim') ? 'swim' : null;
  return { points, name: '', sport };
}

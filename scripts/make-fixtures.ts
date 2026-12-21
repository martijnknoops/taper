/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- the Garmin SDK typings are incomplete; this script only generates test files.
/**
 * Generates the test files in tests/fixtures/. Invented data: straight lines in the North Sea (no address, no person).
 * - loop-10k.gpx / loop-10k.fit: 10.000 m due north, constant 5:00/km → 50:00, start 2026-03-15 08:00 UTC
 * - rit-zonder-tijd.gpx: 3.000 m without timestamps
 * - te-kort.gpx: 200 m
 * Phase 11 (all invented, generated from sine waves):
 * - triatlon-1-zwemmen.gpx, triatlon-2-fietsen.gpx, triatlon-3-lopen.gpx: 1,5 km swim (28:45), T1 3:05, 40 km bike
 *   (1:06:40), T2 1:40, 10 km run (47:30) → 2:27:40 in total
 * - triatlon.fit: the same triathlon as ONE multisport FIT (sessions swim, transition, bike, transition, run)
 * - duatlon-1-lopen.gpx, duatlon-2-fietsen.gpx, duatlon-3-lopen.gpx: 5 km, 20 km, 2,5 km
 * - etappe-1.gpx … etappe-9.gpx: nine stages in an invented desert area, one day apart, each starting where the previous ended
 *   (7 to 9 added on 21 December 2026 for the maximum of 9 routes; 1 to 6 are unchanged)
 * - vlak.gpx: 20 km almost without climbing; heuvels.gpx: 15 km with hills; zonder-hoogte.gpx: 8 km without elevation
 * Run: npx tsx scripts/make-fixtures.ts
 */
import fs from 'node:fs';
import { Encoder, Profile } from '@garmin/fitsdk';

const R = 6371008.8;
const LAT0 = 52.0;
const LON0 = 3.0;
const START = Date.UTC(2026, 2, 15, 8, 0, 0);

function line(distM: number, stepM: number, secPerKm: number | null) {
  const pts: { lat: number; lon: number; ele: number; time: number | null }[] = [];
  for (let d = 0; d <= distM + 1e-6; d += stepM) {
    pts.push({
      lat: LAT0 + (d / R) * (180 / Math.PI),
      lon: LON0,
      ele: Math.round((10 + 5 * Math.sin(d / 800)) * 10) / 10,
      time: secPerKm === null ? null : START + Math.round((d / 1000) * secPerKm * 1000),
    });
  }
  return pts;
}

function gpx(name: string, pts: ReturnType<typeof line>, type = 'running') {
  const body = pts
    .map(
      (p) =>
        `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}"><ele>${p.ele}</ele>${p.time === null ? '' : `<time>${new Date(p.time).toISOString()}</time>`}</trkpt>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="taper-test" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${name}</name><type>${type}</type><trkseg>\n${body}\n</trkseg></trk>\n</gpx>\n`;
}

const ten = line(10000, 5, 300);
fs.writeFileSync('tests/fixtures/loop-10k.gpx', gpx('Testloop 10 km', ten));
fs.writeFileSync('tests/fixtures/rit-zonder-tijd.gpx', gpx('Zonder tijd', line(3000, 10, null), 'cycling'));
fs.writeFileSync('tests/fixtures/te-kort.gpx', gpx('Te kort', line(200, 5, 300)));

// FIT via the official Garmin FIT JavaScript SDK (independent from the parser we use in the app).
const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180);
const enc = new Encoder();
enc.onMesg(Profile.MesgNum.FILE_ID!, { manufacturer: 'development', product: 1, timeCreated: new Date(START), type: 'activity' });
let dist = 0;
for (let i = 0; i < ten.length; i += 2) {
  const p = ten[i]!;
  dist = i * 5;
  enc.onMesg(Profile.MesgNum.RECORD!, {
    timestamp: new Date(p.time!),
    positionLat: semi(p.lat),
    positionLong: semi(p.lon),
    altitude: p.ele,
    distance: dist,
  });
}
enc.onMesg(Profile.MesgNum.SESSION!, { timestamp: new Date(ten[ten.length - 1]!.time!), startTime: new Date(START), sport: 'running', totalDistance: 10000, totalElapsedTime: 3000, totalTimerTime: 3000 });
fs.writeFileSync('tests/fixtures/loop-10k.fit', enc.close());

// ---------- phase 11 ----------

interface P {
  lat: number;
  lon: number;
  ele: number | null;
  time: number | null;
}

/** Deterministic noise in [-1, 1]. */
const noise = (i: number, seed: number) => Math.sin(i * 12.9898 + seed * 78.233) * 0.5 + Math.sin(i * 4.1414 + seed) * 0.5;

/** A curvy invented track: heading changes smoothly with the distance. */
function track(o: {
  lat: number;
  lon: number;
  distM: number;
  stepM: number;
  secPerKm: number | null;
  startMs: number;
  heading: (d: number) => number;
  ele: ((d: number) => number) | null;
  jitterM?: number;
  seed?: number;
}): P[] {
  const out: P[] = [];
  let lat = o.lat;
  let lon = o.lon;
  let i = 0;
  for (let d = 0; d <= o.distM + 1e-6; d += o.stepM, i++) {
    if (d > 0) {
      const h = o.heading(d);
      lat += ((Math.cos(h) * o.stepM) / R) * (180 / Math.PI);
      lon += ((Math.sin(h) * o.stepM) / (R * Math.cos((lat * Math.PI) / 180))) * (180 / Math.PI);
    }
    const j = o.jitterM ?? 0;
    const jl = j ? ((noise(i, o.seed ?? 1) * j) / R) * (180 / Math.PI) : 0;
    out.push({
      lat: lat + jl,
      lon: lon + jl * 0.7,
      ele: o.ele ? Math.round(o.ele(d) * 10) / 10 : null,
      time: o.secPerKm === null ? null : o.startMs + Math.round((d / 1000) * o.secPerKm * 1000),
    });
  }
  return out;
}

function gpxOf(name: string, pts: P[], type: string) {
  const body = pts
    .map(
      (p) =>
        `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${p.ele === null ? '' : `<ele>${p.ele}</ele>`}${p.time === null ? '' : `<time>${new Date(p.time).toISOString()}</time>`}</trkpt>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="taper-test" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${name}</name><type>${type}</type><trkseg>\n${body}\n</trkseg></trk>\n</gpx>\n`;
}

const last = (pts: P[]) => pts[pts.length - 1]!;
const write = (file: string, text: string | Uint8Array) => fs.writeFileSync(`tests/fixtures/${file}`, text);

// Triathlon, start 14 June 2026 07:00 UTC, on an invented coast.
const TRI = Date.UTC(2026, 5, 14, 7, 0, 0);
const swim = track({ lat: 51.9, lon: 3.4, distM: 1500, stepM: 6, secPerKm: 1150, startMs: TRI, heading: (d) => (d < 750 ? 0.4 : 0.4 + Math.PI) + 0.25 * Math.sin(d / 120), ele: (d) => 1 + 0.6 * noise(d, 3), jitterM: 4, seed: 7 });
const t1 = 185;
const bikeStart = last(swim).time! + t1 * 1000;
const bike = track({ lat: last(swim).lat + 0.0004, lon: last(swim).lon, distM: 40000, stepM: 20, secPerKm: 100, startMs: bikeStart, heading: (d) => 1.2 + (2 * Math.PI * d) / 40000 + 0.4 * Math.sin(d / 2500), ele: (d) => 12 + 30 * Math.sin(d / 3100) + 12 * Math.sin(d / 900) });
const t2 = 100;
const runStart = last(bike).time! + t2 * 1000;
const run = track({ lat: last(bike).lat, lon: last(bike).lon + 0.0004, distM: 10000, stepM: 10, secPerKm: 285, startMs: runStart, heading: (d) => -0.6 + (2 * Math.PI * d) / 10000 + 0.3 * Math.sin(d / 700), ele: (d) => 8 + 9 * Math.sin(d / 1300) });
write('triatlon-1-zwemmen.gpx', gpxOf('Triatlon zwemmen', swim, 'swimming'));
write('triatlon-2-fietsen.gpx', gpxOf('Triatlon fietsen', bike, 'cycling'));
write('triatlon-3-lopen.gpx', gpxOf('Triatlon lopen', run, 'running'));

// The same triathlon as one multisport FIT (Garmin FIT SDK, Profile: session.sport "transition" between the legs).
{
  const e = new Encoder();
  e.onMesg(Profile.MesgNum.FILE_ID!, { manufacturer: 'development', product: 1, timeCreated: new Date(TRI), type: 'activity' });
  const legs: [string, P[], number][] = [
    ['swimming', swim, 1500],
    ['cycling', bike, 40000],
    ['running', run, 10000],
  ];
  let sessions = 0;
  legs.forEach(([sport, pts, dist], li) => {
    pts.forEach((p, i) => {
      if (sport === 'cycling' && i % 2) return;
      e.onMesg(Profile.MesgNum.RECORD!, { timestamp: new Date(p.time!), positionLat: semi(p.lat), positionLong: semi(p.lon), altitude: p.ele, distance: (dist * i) / (pts.length - 1) });
    });
    const start = pts[0]!.time!;
    const end = last(pts).time!;
    e.onMesg(Profile.MesgNum.SESSION!, { messageIndex: sessions++, timestamp: new Date(end), startTime: new Date(start), sport, totalDistance: dist, totalElapsedTime: (end - start) / 1000, totalTimerTime: (end - start) / 1000 });
    if (li < legs.length - 1) {
      const next = legs[li + 1]![1][0]!.time!;
      e.onMesg(Profile.MesgNum.SESSION!, { messageIndex: sessions++, timestamp: new Date(next), startTime: new Date(end), sport: 'transition', totalDistance: 0, totalElapsedTime: (next - end) / 1000, totalTimerTime: (next - end) / 1000 });
    }
  });
  e.onMesg(Profile.MesgNum.ACTIVITY!, { timestamp: new Date(last(run).time!), numSessions: sessions, type: 'manual', totalTimerTime: (last(run).time! - TRI) / 1000 });
  write('triatlon.fit', e.close());
}

// Duathlon: run 5 km, bike 20 km, run 2,5 km.
const DUA = Date.UTC(2026, 3, 19, 9, 0, 0);
const d1 = track({ lat: 52.3, lon: 3.1, distM: 5000, stepM: 10, secPerKm: 260, startMs: DUA, heading: (d) => (2 * Math.PI * d) / 5000, ele: (d) => 5 + 4 * Math.sin(d / 600) });
const d2 = track({ lat: last(d1).lat, lon: last(d1).lon, distM: 20000, stepM: 20, secPerKm: 105, startMs: last(d1).time! + 70_000, heading: (d) => 2 + (2 * Math.PI * d) / 20000, ele: (d) => 6 + 10 * Math.sin(d / 1800) });
const d3 = track({ lat: last(d2).lat, lon: last(d2).lon, distM: 2500, stepM: 10, secPerKm: 275, startMs: last(d2).time! + 55_000, heading: (d) => -1 + (2 * Math.PI * d) / 2500, ele: (d) => 5 + 3 * Math.sin(d / 400) });
write('duatlon-1-lopen.gpx', gpxOf('Duatlon lopen 1', d1, 'running'));
write('duatlon-2-fietsen.gpx', gpxOf('Duatlon fietsen', d2, 'cycling'));
write('duatlon-3-lopen.gpx', gpxOf('Duatlon lopen 2', d3, 'running'));

// Nine stages in an invented desert area, one day apart (the first six are used by most tests).
{
  let lat = 29.6;
  let lon = -5.2;
  const lengths = [32000, 38000, 41000, 76000, 42000, 21000, 27000, 35000, 18000];
  lengths.forEach((dist, i) => {
    const start = Date.UTC(2026, 3, 5 + i, 6, 0, 0);
    const pts = track({
      lat,
      lon,
      distM: dist,
      stepM: 40,
      secPerKm: 480 + i * 15,
      startMs: start,
      heading: (d) => 1.3 + 0.5 * Math.sin(d / 6000 + i) + 0.15 * Math.sin(d / 900),
      ele: (d) => 450 + 120 * Math.sin(d / 7000 + i) + 25 * Math.sin(d / 400) + i * 20,
    });
    write(`etappe-${i + 1}.gpx`, gpxOf(`Etappe ${i + 1}`, pts, 'running'));
    lat = last(pts).lat;
    lon = last(pts).lon;
  });
}

// Flat, hilly and without elevation.
write('vlak.gpx', gpxOf('Vlakke rit', track({ lat: 52.6, lon: 4.2, distM: 20000, stepM: 20, secPerKm: 110, startMs: Date.UTC(2026, 4, 2, 8), heading: (d) => 0.2 + 0.6 * Math.sin(d / 3000), ele: (d) => 2 + 0.5 * Math.sin(d / 500) }), 'cycling'));
write('heuvels.gpx', gpxOf('Heuvelloop', track({ lat: 50.3, lon: 5.9, distM: 15000, stepM: 10, secPerKm: 360, startMs: Date.UTC(2026, 8, 20, 9), heading: (d) => (2 * Math.PI * d) / 15000 + 0.5 * Math.sin(d / 1100), ele: (d) => 300 + 120 * Math.sin(d / 1800) + 40 * Math.sin(d / 450) }), 'running'));
write('zonder-hoogte.gpx', gpxOf('Zonder hoogte', track({ lat: 51.2, lon: 2.9, distM: 8000, stepM: 10, secPerKm: 330, startMs: Date.UTC(2026, 9, 11, 10), heading: (d) => (2 * Math.PI * d) / 8000, ele: null }), 'running'));

console.log('Fixtures geschreven in tests/fixtures/');

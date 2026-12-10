/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- the Garmin SDK typings are incomplete; this script only generates test files.
/**
 * Generates the test files in tests/fixtures/. Invented data: straight lines in the North Sea (no address, no person).
 * - loop-10k.gpx / loop-10k.fit: 10.000 m due north, constant 5:00/km → 50:00, start 2026-03-15 08:00 UTC
 * - rit-zonder-tijd.gpx: 3.000 m without timestamps
 * - te-kort.gpx: 200 m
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
console.log('Fixtures geschreven in tests/fixtures/');

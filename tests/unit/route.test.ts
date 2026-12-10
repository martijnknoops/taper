import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGpx } from '@/lib/route/gpx';
import { parseFit } from '@/lib/route/fit';
import { processRaw, routeForPoster, trimRoute, compact, formatDutchDate } from '@/lib/route/process';
import { RouteError } from '@/lib/route/types';

const fixture = (f: string) => fs.readFileSync(`tests/fixtures/${f}`);

describe('GPX', () => {
  it('geeft de juiste afstand en tijd (10 km in 50:00)', () => {
    const parsed = parseGpx(fixture('loop-10k.gpx').toString('utf8'));
    expect(parsed.name).toBe('Testloop 10 km');
    expect(parsed.sport).toBe('run');
    const { facts } = processRaw(parsed.points);
    expect(Math.abs(facts.distanceM - 10000)).toBeLessThanOrEqual(5);
    expect(facts.durationS).toBe(3000);
    expect(facts.avgSecPerKm).toBeCloseTo(300, 0);
    expect(facts.kmSplits.length).toBeGreaterThanOrEqual(9); // 9.999,x m door afronding: 9 volle kilometers
    for (const s of facts.kmSplits) expect(s).toBeCloseTo(300, 0);
    expect(facts.isRide).toBe(false);
    expect(facts.date).toBe('2026-03-15');
    expect(facts.elevationGainM).toBeGreaterThan(0);
  });

  it('werkt zonder tijden', () => {
    const { facts } = processRaw(parseGpx(fixture('rit-zonder-tijd.gpx').toString('utf8')).points);
    expect(Math.abs(facts.distanceM - 3000)).toBeLessThanOrEqual(5);
    expect(facts.durationS).toBeNull();
    expect(facts.kmSplits).toEqual([]);
  });

  it('weigert een te korte route en een bestand zonder route', () => {
    expect(() => processRaw(parseGpx(fixture('te-kort.gpx').toString('utf8')).points)).toThrow(RouteError);
    expect(() => parseGpx('<html></html>')).toThrow(RouteError);
    expect(() => processRaw(parseGpx('<gpx></gpx>').points)).toThrow(/geen route/);
  });

  it('leest rtept, namespaces en zelfsluitende punten', () => {
    const pts = Array.from({ length: 20 }, (_, i) => `<g:rtept lon="3.0" lat="${(52 + i * 0.001).toFixed(4)}"/>`).join('');
    const parsed = parseGpx(`<g:gpx xmlns:g="x">${pts}</g:gpx>`);
    expect(parsed.points).toHaveLength(20);
  });
});

describe('FIT', () => {
  it('geeft dezelfde afstand en tijd als de GPX', async () => {
    const buf = fixture('loop-10k.fit');
    const parsed = await parseFit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    expect(parsed.sport).toBe('run');
    const { facts } = processRaw(parsed.points);
    expect(Math.abs(facts.distanceM - 10000)).toBeLessThanOrEqual(10);
    expect(facts.durationS).toBe(3000);
    expect(facts.date).toBe('2026-03-15');
  });

  it('weigert rommel', async () => {
    await expect(parseFit(new Uint8Array([1, 2, 3, 4]).buffer)).rejects.toThrow();
  });
});

describe('privacy: inkorten en vereenvoudigen', () => {
  const { full } = processRaw(parseGpx(fixture('loop-10k.gpx').toString('utf8')).points);

  it('kort start en einde in met de gekozen afstand (standaard 300 m)', () => {
    const trimmed = trimRoute(full, 300);
    expect(trimmed[0]![3]).toBeGreaterThanOrEqual(300);
    expect(trimmed[trimmed.length - 1]![3]).toBeLessThanOrEqual(full[full.length - 1]![3] - 300);
  });

  it('de route voor de poster bevat geen coördinaten en geen startpunt', () => {
    const route = routeForPoster(full, 300);
    expect(route.length).toBeLessThanOrEqual(1500);
    const json = JSON.stringify(route);
    expect(json).not.toMatch(/52\.0\d{3}/); // geen breedtegraad
    // Oorsprong ligt op de hoek van het kader, niet op de echte start.
    expect(Math.min(...route.map((p) => p[0]))).toBe(0);
    expect(Math.min(...route.map((p) => p[1]))).toBe(0);
  });

  it('vereenvoudigt tot hooguit 1500 punten', () => {
    const many = Array.from({ length: 6000 }, (_, i) => [Math.sin(i / 50) * 1000, i, null, i, null] as [number, number, null, number, null]);
    expect(compact(many).length).toBeLessThanOrEqual(1500);
  });

  it('een te grote privacyzone geeft een duidelijke fout', () => {
    expect(() => trimRoute(full, 6000)).toThrow(/te weinig route/);
  });
});

it('datum in het Nederlands', () => {
  expect(formatDutchDate('2026-03-15')).toBe('Zondag 15 maart 2026');
});

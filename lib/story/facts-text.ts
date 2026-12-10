import type { StoryRequest } from '@/lib/integrations/ai/types';
import { fmtKm, fmtPace, fmtSpeed, fmtTime } from './format';

/** The facts exactly as the AI receives them. The story check allows only numbers written like this. */
export function factsAsText(req: StoryRequest): string {
  const f = req.facts;
  const lines = [`Sport: ${f.isRide ? 'fietsen' : 'lopen'}`, `Afstand: ${fmtKm(f.distanceM)} km`];
  if (f.durationS !== null) lines.push(`Tijd: ${fmtTime(f.durationS)}`);
  if (f.avgSecPerKm !== null)
    lines.push(f.isRide ? `Gemiddelde snelheid: ${fmtSpeed(f.avgSecPerKm)} km/u` : `Gemiddeld tempo: ${fmtPace(f.avgSecPerKm)}/km`);
  if (f.elevationGainM !== null) lines.push(`Hoogtemeters: ${f.elevationGainM}`);
  if (f.fastestKm !== null) {
    const v = f.kmSplits[f.fastestKm - 1]!;
    lines.push(`Snelste kilometer: km ${f.fastestKm} (${f.isRide ? fmtSpeed(v) + ' km/u' : fmtPace(v) + '/km'})`);
  }
  if (f.slowestKm !== null) {
    const v = f.kmSplits[f.slowestKm - 1]!;
    lines.push(`Zwaarste kilometer: km ${f.slowestKm} (${f.isRide ? fmtSpeed(v) + ' km/u' : fmtPace(v) + '/km'})`);
  }
  if (f.firstHalfSecPerKm !== null && f.secondHalfSecPerKm !== null && !f.isRide) {
    const diff = Math.round(f.secondHalfSecPerKm - f.firstHalfSecPerKm);
    lines.push(diff < 0 ? `Tweede helft sneller: ${-diff} seconden per km` : diff > 0 ? `Tweede helft trager: ${diff} seconden per km` : 'Beide helften even snel');
  }
  if (f.date) lines.push(`Datum: ${f.date}`);
  if (req.place) lines.push(`Plaats: ${req.place}`);
  return lines.join('\n');
}

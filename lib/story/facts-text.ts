import type { StoryMulti, StoryRequest } from '@/lib/integrations/ai/types';
import { fmtKm, fmtPace, fmtSpeed, fmtTime } from './format';

/** The facts exactly as the AI receives them. The story check allows only numbers written like this. */
export function factsAsText(req: StoryRequest): string {
  if (req.multi) return multiFactsAsText(req, req.multi);
  const f = req.facts;
  const walk = req.sport === 'wandelen';
  const lines = [`Sport: ${req.sport ?? (f.isRide ? 'fietsen' : 'lopen')}`, `Afstand: ${fmtKm(f.distanceM)} km`];
  if (f.durationS !== null) lines.push(`Tijd: ${fmtTime(f.durationS)}`);
  // A walk is not about pace: no pace, fastest km or halves, but the km with the most climbing.
  if (f.avgSecPerKm !== null && !walk)
    lines.push(f.isRide ? `Gemiddelde snelheid: ${fmtSpeed(f.avgSecPerKm)} km/u` : `Gemiddeld tempo: ${fmtPace(f.avgSecPerKm)}/km`);
  if (f.elevationGainM !== null) lines.push(`Hoogtemeters: ${f.elevationGainM}`);
  if (walk && f.steepestKm && f.steepestKmGainM) lines.push(`Zwaarste kilometer: km ${f.steepestKm} (${f.steepestKmGainM} hoogtemeters)`);
  if (f.fastestKm !== null && !walk) {
    const v = f.kmSplits[f.fastestKm - 1]!;
    lines.push(`Snelste kilometer: km ${f.fastestKm} (${f.isRide ? fmtSpeed(v) + ' km/u' : fmtPace(v) + '/km'})`);
  }
  if (f.slowestKm !== null && !walk) {
    const v = f.kmSplits[f.slowestKm - 1]!;
    lines.push(`Zwaarste kilometer: km ${f.slowestKm} (${f.isRide ? fmtSpeed(v) + ' km/u' : fmtPace(v) + '/km'})`);
  }
  if (f.firstHalfSecPerKm !== null && f.secondHalfSecPerKm !== null && !f.isRide && !walk) {
    const diff = Math.round(f.secondHalfSecPerKm - f.firstHalfSecPerKm);
    lines.push(diff < 0 ? `Tweede helft sneller: ${-diff} seconden per km` : diff > 0 ? `Tweede helft trager: ${diff} seconden per km` : 'Beide helften even snel');
  }
  if (f.date) lines.push(`Datum: ${f.date}`);
  if (req.place) lines.push(`Plaats: ${req.place}`);
  return lines.join('\n');
}

const SPORT_WORDS = { wandelen: 'wandelen', zwemmen: 'zwemmen', fietsen: 'fietsen', lopen: 'lopen', anders: 'andere sport' } as const;

/** True when the total time of parts includes every transition (the finish time). */
export function totalIncludesTransitions(m: StoryMulti): boolean {
  return m.kind === 'onderdelen' && m.transitions.length === m.legs.length - 1 && m.transitions.every((t) => t !== null);
}

/** Several routes: totals first, then every leg (and transition) in order. */
function multiFactsAsText(req: StoryRequest, m: StoryMulti): string {
  const f = req.facts;
  const word = m.kind === 'onderdelen' ? 'onderdelen' : 'etappes';
  const lines = [m.kind === 'onderdelen' ? `Soort: één wedstrijd in ${m.legs.length} onderdelen` : `Soort: tocht in ${m.legs.length} etappes`];
  lines.push(`Aantal ${word}: ${m.legs.length}`, `Totale afstand: ${fmtKm(f.distanceM)} km`);
  if (f.durationS !== null) lines.push(`Totale tijd: ${fmtTime(f.durationS)}${totalIncludesTransitions(m) ? ' (wissels inbegrepen)' : ''}`);
  if (f.elevationGainM !== null) lines.push(`Hoogtemeters in totaal: ${f.elevationGainM}`);
  m.legs.forEach((l, i) => {
    let line = `${m.kind === 'onderdelen' ? 'Onderdeel' : 'Etappe'} ${i + 1}: ${l.name} (${SPORT_WORDS[l.sport]}), ${fmtKm(l.facts.distanceM)} km`;
    if (l.facts.durationS !== null) line += ` in ${fmtTime(l.facts.durationS)}`;
    if (m.kind === 'etappes' && l.facts.elevationGainM !== null) line += `, ${l.facts.elevationGainM} hoogtemeters`;
    lines.push(line);
    const t = m.transitions[i];
    if (m.kind === 'onderdelen' && i < m.legs.length - 1 && t !== null && t !== undefined) lines.push(`Wissel T${i + 1}: ${fmtTime(t)}`);
  });
  if (f.date) lines.push(`Datum: ${f.date}`);
  if (req.place) lines.push(`Plaats: ${req.place}`);
  return lines.join('\n');
}

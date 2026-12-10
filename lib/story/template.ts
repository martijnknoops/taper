import type { RouteFacts, Tone } from '@/lib/poster/types';
import { fmtKm, fmtPer, fmtTime } from './format';

/**
 * The template story from the test page (docs/Taper Zone 2.html, function story()).
 * Deterministic: every number comes straight from the facts. Used as mock and as fallback for the AI.
 */
export function templateStory(f: RouteFacts, tone: Tone): string {
  const km = fmtKm(f.distanceM);
  if (f.durationS === null || f.avgSecPerKm === null) {
    return `${km} km${f.elevationGainM ? ` en ${f.elevationGainM} hoogtemeters` : ''}. Dit bestand bevat geen tijden, daarom staan er geen tempo's op deze poster.`;
  }
  const verb = f.isRide ? 'reed' : 'liep';
  const fast = f.fastestKm;
  const slow = f.slowestKm;
  const F = fast ? fmtPer(f.isRide, f.kmSplits[fast - 1]!) : '';
  const W = slow ? fmtPer(f.isRide, f.kmSplits[slow - 1]!) : '';
  const time = fmtTime(f.durationS);

  if (tone === 'kort') {
    return fast && slow ? `${km} km in ${time}. Snelste km: ${fast}. Zwaarste km: ${slow}. Gedaan.` : `${km} km in ${time}. Gedaan.`;
  }
  if (tone === 'trots') {
    let t = `${km} km. ${time} op de klok.`;
    if (fast && slow) t += ` Ook km ${slow}, de zwaarste van de dag (${W}), ${verb} je uit. Op km ${fast} ging het het vlotst: ${F}.`;
    return t + ' Dit is het bewijs.';
  }
  let t = `${km} km in ${time}, gemiddeld ${fmtPer(f.isRide, f.avgSecPerKm)}.`;
  if (fast && slow) t += ` Je snelste kilometer was km ${fast} (${F}), km ${slow} was de zwaarste (${W}).`;
  if (f.firstHalfSecPerKm !== null && f.secondHalfSecPerKm !== null && !f.isRide) {
    const diff = Math.round(f.secondHalfSecPerKm - f.firstHalfSecPerKm);
    t +=
      diff < 0
        ? ` De tweede helft ${verb} je ${-diff} seconden per km sneller dan de eerste.`
        : diff > 0
          ? ` In de tweede helft verloor je ${diff} seconden per km ten opzichte van de eerste.`
          : ` Beide helften ${verb} je in hetzelfde tempo.`;
  }
  return t;
}

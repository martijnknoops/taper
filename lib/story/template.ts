import type { PosterSport, RouteFacts, Tone } from '@/lib/poster/types';
import type { StoryMulti } from '@/lib/integrations/ai/types';
import { totalIncludesTransitions } from './facts-text';
import { fmtKm, fmtPer, fmtTime } from './format';
import { MAX_STORY_LENGTH } from './check';

/**
 * The template story from the test page (docs/Taper Zone 2.html, function story()).
 * Deterministic: every number comes straight from the facts. Used as mock and as fallback for the AI.
 */
export function templateStory(f: RouteFacts, tone: Tone, multi?: StoryMulti, sport?: PosterSport): string {
  if (multi && multi.legs.length >= 2) return multiTemplate(f, tone, multi);
  if (sport === 'wandelen') return walkTemplate(f, tone);
  const km = fmtKm(f.distanceM);
  if (f.durationS === null || f.avgSecPerKm === null) {
    return `${km} km${f.elevationGainM ? ` en ${f.elevationGainM} hoogtemeters` : ''}. Dit bestand bevat geen tijden, daarom staan er geen tempo's op deze poster.`;
  }
  const verb = sport === 'zwemmen' ? 'zwom' : f.isRide ? 'reed' : 'liep';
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

/** A walk (phase 15): distance, time and climbing. No pace, no fastest km. */
function walkTemplate(f: RouteFacts, tone: Tone): string {
  const km = fmtKm(f.distanceM);
  const time = f.durationS !== null ? fmtTime(f.durationS) : null;
  const gain = f.elevationGainM ? ` en ${f.elevationGainM} hoogtemeters` : '';
  const hard = f.steepestKm && f.steepestKmGainM ? { km: f.steepestKm, gain: f.steepestKmGainM } : null;
  if (tone === 'kort') return `${km} km${time ? ` in ${time}` : ''}.${hard ? ` Zwaarste km: ${hard.km}.` : ''} Gedaan.`;
  if (tone === 'trots') {
    const climb = hard ? ` Ook km ${hard.km}, de zwaarste van de dag (${hard.gain} hoogtemeters), wandelde je uit.` : '';
    return `${km} km te voet${time ? `, ${time} onderweg` : ''}.${climb} Dit is het bewijs.`;
  }
  return `Je wandelde ${km} km${time ? ` in ${time}` : ''}${time && gain ? `, goed voor ${f.elevationGainM} hoogtemeters` : gain}.${hard ? ` Km ${hard.km} was de zwaarste, met ${hard.gain} hoogtemeters.` : ''}`;
}

/** Several routes (phase 11). Every number comes from the totals or a leg, exactly as in factsAsText(). */
function multiTemplate(f: RouteFacts, tone: Tone, m: StoryMulti): string {
  const km = fmtKm(f.distanceM);
  const time = f.durationS !== null ? fmtTime(f.durationS) : null;
  const count = m.legs.length;
  const word = m.kind === 'onderdelen' ? 'onderdelen' : 'etappes';
  const gain = f.elevationGainM ? ` en ${f.elevationGainM} hoogtemeters` : '';
  if (tone === 'kort') return time ? `${km} km in ${time}. Gedaan.` : `${km} km${gain}. Gedaan.`;
  if (tone === 'trots') return `${count} ${word}, ${km} km${time ? `, ${time} op de klok` : gain}. Dit is het bewijs.`;

  const legText = (l: StoryMulti['legs'][number]) => `${l.name} ${fmtKm(l.facts.distanceM)} km${l.facts.durationS !== null ? ` in ${fmtTime(l.facts.durationS)}` : ''}`;
  let total: string;
  if (m.kind === 'onderdelen') total = `Samen ${km} km${time ? ` in ${time}${totalIncludesTransitions(m) ? ', wissels inbegrepen' : ''}` : ''}.`;
  else total = `${count} etappes, samen ${km} km${time ? ` in ${time}` : ''}${gain}.`;
  const list = `${m.legs.map(legText).join(', ')}.`;
  const longest = m.legs.reduce((a, b) => (b.facts.distanceM > a.facts.distanceM ? b : a));
  const full = m.kind === 'onderdelen' ? `${list} ${total}` : `${total} De langste was ${longest.name} met ${fmtKm(longest.facts.distanceM)} km.`;
  return full.length <= MAX_STORY_LENGTH ? full : total;
}

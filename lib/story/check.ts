import type { PosterSport, RouteFacts } from '@/lib/poster/types';
import type { StoryMulti } from '@/lib/integrations/ai/types';
import { factsAsText } from './facts-text';
import { fmtKm, fmtPace, fmtSpeed, fmtTime } from './format';

/**
 * Checks an AI story against the facts. EVERY number in the text must appear, written exactly the same way,
 * in the facts we gave the AI (or in the customer's own place/note). With several routes that is every number of every
 * leg, every transition and the totals (phase 11). Spelled-out numbers are rejected too,
 * because we cannot check them reliably. When in doubt: reject (the caller then uses the template story).
 */
export const MAX_STORY_LENGTH = 320;

const NUMBER_TOKEN = /\d+(?:[.,:]\d+)*/g;
const NUMBER_WORDS =
  /\b(twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf|dertien|veertien|vijftien|zestien|zeventien|achttien|negentien|twintig|dertig|veertig|vijftig|zestig|zeventig|tachtig|negentig|honderd|duizend|miljoen|half|halve|anderhalf|kwart|dubbel)\b/i;

/** Verbs that only fit one sport. A story with a verb of another sport than the chosen one is rejected (phase 15). */
const SPORT_VERBS: Record<PosterSport, RegExp> = {
  wandelen: /\b(wandel(de|den|t|en|ing|tocht)?|gewandeld)\b/i,
  lopen: /\b(liep|liepen|loop|loopt|lopen|gelopen|ren|rent|rennen|rende|renden|gerend)\b/i,
  fietsen: /\b(reed|reden|rijdt|rijden|gereden|fiets|fietst|fietste|fietsten|fietsen|gefietst)\b/i,
  zwemmen: /\b(zwem|zwemt|zwom|zwommen|zwemmen|gezwommen)\b/i,
};

export function allowedNumbers(f: RouteFacts, place = '', note = '', multi?: StoryMulti, sport?: PosterSport): Set<string> {
  const allowed = new Set<string>();
  const add = (s: string) => {
    for (const m of s.match(NUMBER_TOKEN) ?? []) allowed.add(m);
  };
  add(factsAsText({ facts: f, tone: 'nuchter', place, note: '', multi, sport }));
  if (multi)
    for (const l of multi.legs) {
      add(fmtKm(l.facts.distanceM));
      if (l.facts.durationS !== null) add(fmtTime(l.facts.durationS));
    }
  add(place);
  add(note);
  // Variants of the same facts that are written differently but mean exactly the same.
  add(fmtKm(f.distanceM));
  if (f.durationS !== null) add(fmtTime(f.durationS));
  if (f.avgSecPerKm !== null && sport !== 'wandelen') add(f.isRide ? fmtSpeed(f.avgSecPerKm) : fmtPace(f.avgSecPerKm));
  if (f.date) {
    const [y, m, d] = f.date.split('-');
    allowed.add(y!);
    allowed.add(String(Number(d)));
    allowed.add(String(Number(m)));
  }
  return allowed;
}

export interface CheckResult {
  ok: boolean;
  problems: string[];
}

export function checkStory(text: string, f: RouteFacts, place = '', note = '', multi?: StoryMulti, sport?: PosterSport): CheckResult {
  const problems: string[] = [];
  const t = text.trim();
  if (!t) problems.push('leeg');
  if (t.length > MAX_STORY_LENGTH) problems.push(`te lang (${t.length} tekens)`);
  const allowed = allowedNumbers(f, place, note, multi, sport);
  for (const token of t.match(NUMBER_TOKEN) ?? []) {
    // Accept a trailing sentence period glued to a number ("in 50:00.") by trimming it first.
    const clean = token.replace(/[.,:]+$/, '');
    if (!allowed.has(clean)) problems.push(`getal "${clean}" staat niet in de feiten`);
  }
  const word = t.match(NUMBER_WORDS);
  if (word) problems.push(`uitgeschreven getal "${word[0]}"`);
  const wrong = sport && !multi ? Object.entries(SPORT_VERBS).find(([s, re]) => s !== sport && re.test(t)) : undefined;
  if (wrong) problems.push(`woord van een andere sport (${wrong[0]})`);
  if (/[%‰]/.test(t)) problems.push('percentage');
  if (/https?:|www\.|<|>/.test(t)) problems.push('link of opmaak');
  return { ok: problems.length === 0, problems };
}

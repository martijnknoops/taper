import { FORMATS, type Format } from '@/lib/pricing';
import { posterLayout, posterSizeMm, type PosterLayout } from './render';
import { orientationOf, type PosterConfig } from './types';

/** Layout of a poster on a paper format: the same measurements as the preview and the print file. */
export function layoutFor(cfg: PosterConfig, format: Format): PosterLayout {
  return posterLayout(cfg, posterSizeMm(FORMATS[format], orientationOf(cfg)));
}

const join = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} en ${items.at(-1)}`);

/** What was shortened automatically, for the customer. Empty when nothing was, or when the poster does not fit at all. */
export function shortenedNotices(l: PosterLayout): string[] {
  if (l.overflow) return [];
  const out: string[] = [];
  if (l.shortened.story === 'ingekort') out.push('Het verhaal is ingekort zodat alles op de poster past.');
  if (l.shortened.story === 'weg') out.push('Er is geen plaats voor het verhaal. Het staat niet op de poster.');
  if (l.shortened.legend) out.push('De legende staat iets kleiner zodat alles past.');
  if (l.shortened.profile) out.push('Het hoogteprofiel is iets lager zodat alles past.');
  if (l.shortened.title) out.push('De titel staat iets kleiner zodat alles past.');
  return out;
}

/**
 * Why this poster cannot be ordered, and what the customer can do; null when it fits. The story is not mentioned as a
 * solution: by then it is already off the poster.
 */
export function fitProblem(l: PosterLayout): string | null {
  if (!l.overflow) return null;
  const texts = (
    [
      ['de titel', l.lines.title],
      ['de datum en plaats', l.lines.sub],
      ['de naam', l.lines.name],
      ['de persoonlijke boodschap', l.lines.msg],
    ] as const
  ).filter(([, lines]) => lines > 0);
  // What takes more than one line; nothing does: everything that is filled in.
  const long = texts.filter(([, lines]) => lines > 1);
  const names = (long.length ? long : texts).map(([name]) => name);
  const off = [...(l.hasNotes ? ['de markeringen'] : []), ...(l.hasProfile ? ['het hoogteprofiel'] : [])];
  const todo = [...(names.length ? [`Maak ${join(names)} korter`] : []), ...(off.length ? [`${names.length ? 'zet' : 'Zet'} ${join(off)} uit`] : [])];
  return `Je poster past niet: er staat te veel tekst op. ${todo.join(', of ')}${todo.length ? ', tot alles past.' : 'Zet een van de cijfers uit.'}`;
}

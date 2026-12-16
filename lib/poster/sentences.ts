/** Dutch abbreviations that end with a full stop without ending the sentence. */
const ABBREVIATIONS = new Set(['bv', 'bijv', 'nr', 'st', 'ca', 'dr', 'mr', 'mevr', 'dhr', 'resp', 'incl', 'excl', 'min', 'max', 'gem', 'o.a', 'd.w.z', 'm.a.w', 'a.u.b', 'i.p.v', 't.o.v', 'km/u']);

/**
 * The text and its shorter versions, longest first, each ending at the end of a sentence: "A. B. C." gives
 * ["A. B. C.", "A. B.", "A."]. Used to shorten the story on a poster without ever cutting a sentence in two.
 * Own code instead of Intl.Segmenter: the browser (preview) and the server (print file) must give the same result.
 */
export function sentencePrefixes(text: string): string[] {
  const full = text.trim();
  if (!full) return [];
  const out: string[] = [];
  for (const m of full.matchAll(/[.!?…]+["'”’»)\]]*(?=\s)/g)) {
    const before = full.slice(0, m.index);
    const word = before.match(/[^\s("'“‘«]*$/)![0].toLowerCase();
    if (m[0] === '.' && ABBREVIATIONS.has(word)) continue;
    const end = m.index + m[0].length;
    const next = full.slice(end).trimStart()[0] ?? '';
    // "…" or "?!" in the middle of a sentence: the next word has no capital.
    if (next !== next.toUpperCase()) continue;
    out.push(full.slice(0, end));
  }
  return [full, ...out.reverse()];
}

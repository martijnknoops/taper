import metricsJson from './metrics.json';

/**
 * Text that can be printed on the poster. A character that one of the poster fonts does not have (every emoji, but also
 * arrows, stars or Cyrillic) would be printed as an empty box, so it never gets there (decided 23 December 2026).
 * The editor, the GPX reader, the order validation and the poster itself (preview, PNG and PDF) all use this.
 *
 * Printable = in lib/poster/metrics.json for every font a customer text can have. Montserrat is only the footer.
 * Unicode properties: https://unicode.org/reports/tr51/#Emoji_Properties
 */
const TEXT_FONTS = Object.entries(metricsJson as Record<string, { widths: Record<string, number> }>)
  .filter(([key]) => key !== 'montserrat700')
  .map(([, m]) => m.widths);

/** Everything a customer text can contain, as one string per character. */
export const PRINTABLE: ReadonlySet<string> = new Set(
  Object.keys(TEXT_FONTS[0]!).filter((c) => !/[\p{M}\p{C}]/u.test(c) && c !== '\u00a0' && TEXT_FONTS.every((w) => w[c])),
);

/** Written differently, same meaning. */
const REPLACE: Record<string, string> = {
  '‛': "'",
  '‟': '"',
  '‐': '-',
  '‑': '-',
  '‒': '–',
  '―': '—',
  '→': '–',
  '←': '–',
  '↔': '–',
  '⇒': '–',
  '➔': '–',
  '➜': '–',
};

const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\p{Surrogate}]/u;
/** Marks the place of a character that was left out. Cannot be in the input: control characters are dropped. */
const GAP = '\u0000';

export type LeftOut = 'emoji' | 'tekens' | null;

function printable(ch: string): string | null {
  if (PRINTABLE.has(ch) || ch === '\n') return ch;
  if (/\s/.test(ch)) return ' ';
  // Invisible (joiners, variation selectors, soft hyphens) or a loose accent: disappears without a trace.
  if (/[\p{M}\p{Cc}\p{Cf}]/u.test(ch)) return '';
  if (REPLACE[ch]) return REPLACE[ch];
  if (EMOJI.test(ch)) return null;
  // "ﬁ" → "fi", "𝗥" → "R", and a letter with an accent the fonts do not have → the letter.
  const plain = [...ch.normalize('NFKD')].filter((c) => !/\p{M}/u.test(c));
  if (!plain.length || !plain.every((c) => PRINTABLE.has(c))) return null;
  // "10⅓" must not become "101⁄3".
  return (plain.includes('⁄') ? ' ' : '') + plain.join('');
}

/** Cleans while typing: spaces the customer typed stay, only the gap of a left-out character is closed. */
export function cleanTyped(input: string): { text: string; leftOut: LeftOut } {
  let leftOut: LeftOut = null;
  let marked = '';
  for (const ch of input.replace(/\r\n?/g, '\n').normalize('NFC')) {
    const out = printable(ch);
    if (out === null && leftOut !== 'emoji') leftOut = EMOJI.test(ch) ? 'emoji' : 'tekens';
    marked += out ?? GAP;
  }
  const text = marked.replace(/ *\u0000[ \u0000]*/g, (gap, at: number, all: string) => {
    const before = all[at - 1];
    const after = all[at + gap.length];
    if (!before || before === '\n') return '';
    if (after && /[.,;:!?)\n]/.test(after)) return '';
    if (gap.includes(' ')) return ' ';
    return after && /[\p{L}\p{N}]/u.test(before) && /[\p{L}\p{N}]/u.test(after) ? ' ' : '';
  });
  return { text, leftOut };
}

/** Final text: also without double spaces and without spaces at the start and end (of every line). */
export function cleanPosterText(input: string): string {
  return cleanTyped(input).text.replace(/ {2,}/g, ' ').replace(/ ?\n ?/g, '\n').trim();
}

/** What the customer reads under the field. */
export const LEFT_OUT_NOTICE: Record<Exclude<LeftOut, null>, string> = {
  emoji: 'Emoji kunnen niet op de poster en zijn weggelaten.',
  tekens: 'Sommige tekens kunnen niet op de poster en zijn weggelaten.',
};

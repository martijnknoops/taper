/**
 * The characters in the web fonts (public/fonts/web/*.woff2, made by scripts/web-fonts.ts). The originals in public/fonts/
 * stay whole: the print PDF, the PNG and the gift card PDF use those.
 *
 * Never fewer than what can be printed (lib/poster/metrics.json): otherwise the preview in the editor would show another
 * letter than the poster.
 */
import { preload } from 'react-dom';
import metrics from './poster/metrics.json';

const RANGES: [number, number][] = [
  [0x20, 0x7e], // Basic Latin
  [0xa0, 0xff], // Latin-1 Supplement
  [0x100, 0x17f], // Latin Extended-A
  [0x2010, 0x2027], // dashes, quotation marks, bullet, ellipsis
  [0x2030, 0x203a], // per mille, primes, single angle quotation marks
  [0x20ac, 0x20ac], // euro
  [0x2190, 0x2199], // arrows in links and buttons
];

export function webFontCharacters(): string {
  const chars = new Set<string>();
  for (const [from, to] of RANGES) for (let c = from; c <= to; c++) chars.add(String.fromCodePoint(c));
  for (const font of Object.values(metrics)) for (const c of Object.keys(font.widths)) chars.add(c);
  return [...chars].join('');
}

/** In the first screen of every page: normal text, menu and buttons, titles. Preloaded in app/layout.tsx. */
export const PRELOADED_FONTS = ['Inter-400', 'Inter-600', 'Montserrat-700'] as const;

export const webFontUrl = (name: string) => `/fonts/web/${name}.woff2`;

/** Only for what is in the first screen. Docs: https://react.dev/reference/react-dom/preload */
export function preloadFont(name: string) {
  preload(webFontUrl(name), { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
}

/** For pages with the slogan (italic) in the first screen. */
export const preloadSloganFont = () => preloadFont('Montserrat-700-italic');

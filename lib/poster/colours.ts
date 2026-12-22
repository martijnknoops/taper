/**
 * Fixed colours for the legs of a multi-route poster (phase 11), in the Taper house style: ink and signal yellow
 * first, then calm, clearly different colours. One set for light paper, one for dark paper.
 * tests/unit/zone3.test.ts checks: contrast ≥ 3:1 on every paper it is used on (WCAG 1.4.11, graphical objects),
 * and every pair at least ΔE 20 apart (CIE76), so neighbouring legs never look alike. One colour per leg: as many as MAX_LEGS
 * (9 since 21 December 2026: plum and lime added).
 */
export const LEG_COLOURS_LIGHT = ['#16213a', '#c2410c', '#1d4ed8', '#15803d', '#be185d', '#0f766e', '#6d28d9', '#854d0e', '#701a75'] as const;
export const LEG_COLOURS_DARK = ['#ffd400', '#ffffff', '#7dd3fc', '#f9a8d4', '#86efac', '#fdba74', '#c4b5fd', '#5eead4', '#bef264'] as const;

/** Taper house colours (see app/globals.css). */
export const INK = '#16213a';
export const YELLOW = '#ffd400';
export const OFF_WHITE = '#f6f4ef';

function channel(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(channel) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export const isDarkPaper = (paper: string) => luminance(paper) < 0.3;

export function legColours(paper: string): readonly string[] {
  return isDarkPaper(paper) ? LEG_COLOURS_DARK : LEG_COLOURS_LIGHT;
}

/** CIE76 colour difference (Lab, D65). */
export function deltaE(a: string, b: string): number {
  const lab = (hex: string) => {
    const [r, g, bl] = rgb(hex).map(channel) as [number, number, number];
    const x = (0.4124 * r + 0.3576 * g + 0.1805 * bl) / 0.95047;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    const z = (0.0193 * r + 0.1192 * g + 0.9505 * bl) / 1.08883;
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))] as const;
  };
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

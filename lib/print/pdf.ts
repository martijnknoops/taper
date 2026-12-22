import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import SVGtoPDF from 'svg-to-pdfkit';
import { posterSizeMm, renderPosterSvg } from '@/lib/poster/render';
import { orientationOf, type PosterConfig } from '@/lib/poster/types';
import { FORMATS, type Format } from '@/lib/pricing';

/**
 * Print file: a vector PDF from THE SAME SVG as the preview (lib/poster/render.ts).
 * - Exact format (portrait or landscape) plus bleed on every side (Gelato asks 4 mm, see docs/beslissingen.md).
 * - Text stays text with the TTF fonts embedded (subset); route and shapes stay vectors. No raster images.
 * - Colours in sRGB: Gelato recommends sRGB for posters (support.gelato.com, "design requirements for PDF uploads").
 * Docs: https://pdfkit.org/docs/text.html#fonts , https://github.com/alafr/SVG-to-PDFKit
 */
export const FONT_FILES = {
  archivo800: 'ArchivoCondensed-800.ttf',
  archivo700: 'ArchivoCondensed-700.ttf',
  fraunces700: 'Fraunces-700.ttf',
  fraunces600i: 'Fraunces-600-italic.ttf',
  grotesk700: 'SpaceGrotesk-700.ttf',
  grotesk500: 'SpaceGrotesk-500.ttf',
  inter400: 'Inter-400.ttf',
  inter700: 'Inter-700.ttf',
  montserrat700: 'Montserrat-700.ttf',
} as const;
export type FontFileKey = keyof typeof FONT_FILES;

const MM_TO_PT = 72 / 25.4;

/** Maps an SVG font-family + weight + style to one of our embedded font files. */
export function fontKey(family: string, weight: number, italic: boolean): FontFileKey {
  const f = family.toLowerCase();
  if (f.includes('archivo')) return weight >= 800 ? 'archivo800' : 'archivo700';
  if (f.includes('fraunces')) return italic ? 'fraunces600i' : 'fraunces700';
  if (f.includes('grotesk')) return weight >= 700 ? 'grotesk700' : 'grotesk500';
  if (f.includes('montserrat')) return 'montserrat700';
  return weight >= 600 ? 'inter700' : 'inter400';
}

/** svg-to-pdfkit only passes "bold yes/no", so we encode the exact font in the family name first. */
export function encodeFonts(svg: string): string {
  return svg.replace(/font-family="([^"]+)" font-weight="(\d+)"( font-style="italic")?/g, (_m, fam: string, w: string, it?: string) => {
    const decoded = fam.replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    return `font-family="TPF-${fontKey(decoded, Number(w), !!it)}"`;
  });
}

export interface PdfResult {
  bytes: Uint8Array;
  widthPt: number;
  heightPt: number;
}

export async function renderPosterPdf(config: PosterConfig, format: Format, bleedMm: number, title: string): Promise<PdfResult> {
  // Landscape posters get a landscape page: the print file follows the customer's choice (phase 11).
  const f = posterSizeMm(FORMATS[format], orientationOf(config));
  const widthPt = (f.widthMm + 2 * bleedMm) * MM_TO_PT;
  const heightPt = (f.heightMm + 2 * bleedMm) * MM_TO_PT;
  const svg = encodeFonts(renderPosterSvg(config, { widthMm: f.widthMm, heightMm: f.heightMm, bleedMm, title }));

  const doc = new PDFDocument({
    size: [widthPt, heightPt],
    margin: 0,
    autoFirstPage: true,
    info: { Title: title, Author: 'Taper', Creator: 'Taper printbestand' },
    pdfVersion: '1.6',
  });
  const fontDir = path.join(process.cwd(), 'public', 'fonts');
  for (const [key, file] of Object.entries(FONT_FILES)) doc.registerFont(`TPF-${key}`, fs.readFileSync(path.join(fontDir, file)));

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((resolve, reject) => {
    doc.on('end', () => resolve());
    doc.on('error', reject);
  });
  SVGtoPDF(doc, svg, 0, 0, {
    width: widthPt,
    height: heightPt,
    preserveAspectRatio: 'xMidYMid meet',
    assumePt: false,
    fontCallback: (family: string) => {
      const name = family.replace(/['"]/g, '').trim();
      return name.replace(/^TPF-/, '') in FONT_FILES ? name : 'TPF-inter400';
    },
    warningCallback: (w: string) => console.warn(`[pdf] ${w}`),
  });
  doc.end();
  await done;
  return { bytes: new Uint8Array(Buffer.concat(chunks)), widthPt, heightPt };
}

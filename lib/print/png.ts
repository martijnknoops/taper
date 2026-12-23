import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { posterSizeMm, renderPosterSvg } from '@/lib/poster/render';
import { orientationOf, type PosterConfig } from '@/lib/poster/types';
import { FORMATS, type Format } from '@/lib/pricing';
import { FONT_FILES, fontKey, type FontFileKey } from './pdf';

/**
 * Print file for Printumo: a PNG from THE SAME SVG as the preview and the PDF. Printumo does not accept PDF
 * (https://printumo.com/api-docs, as summarised in docs/opdrachten/printumo-preview-2026-12-22.md).
 * - No bleed: Printumo crops from the centre to the ratio of the size, so the file has exactly that ratio.
 * - 300 dpi is our own choice; Printumo does not name a resolution.
 * - resvg only gets the font files of public/fonts, never system fonts, so Vercel draws the same letters as here.
 * Docs: https://github.com/thx/resvg-js
 */
export const PNG_DPI = 300;
/** Printumo's limit. */
export const PNG_MAX_BYTES = 150 * 1024 * 1024;

/** The family name INSIDE each font file (resvg looks fonts up by that name, the weight and the style). */
export const FAMILY_IN_FILE: Record<FontFileKey, string> = {
  archivo800: 'Archivo ExtraCondensed',
  archivo700: 'Archivo ExtraCondensed',
  fraunces700: 'Fraunces 144pt',
  fraunces600i: 'Fraunces 144pt',
  grotesk700: 'Space Grotesk',
  grotesk500: 'Space Grotesk',
  inter400: 'Inter',
  inter700: 'Inter',
  montserrat700: 'Montserrat',
};

function withFileFamilies(svg: string): string {
  return svg.replace(
    /font-family="([^"]+)" font-weight="(\d+)"( font-style="italic")?/g,
    (_m, fam: string, w: string, it?: string) => {
      return `font-family="${FAMILY_IN_FILE[fontKey(fam, Number(w), !!it)]}" font-weight="${w}"${it ?? ''}`;
    },
  );
}

export interface PngResult {
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

const px = (mm: number) => Math.round((mm / 25.4) * PNG_DPI);

export async function renderPosterPng(config: PosterConfig, format: Format, title: string): Promise<PngResult> {
  const f = posterSizeMm(FORMATS[format], orientationOf(config));
  const widthPx = px(f.widthMm);
  const heightPx = px(f.heightMm);
  const svg = withFileFamilies(
    renderPosterSvg(config, { widthMm: f.widthMm, heightMm: f.heightMm, bleedMm: 0, title }),
  );
  const fontDir = path.join(process.cwd(), 'public', 'fonts');
  const image = new Resvg(svg, {
    fitTo: { mode: 'width', value: widthPx },
    font: {
      loadSystemFonts: false,
      fontFiles: Object.values(FONT_FILES).map((file) => path.join(fontDir, file)),
      defaultFontFamily: 'Inter',
    },
  }).render();
  // Never send a file with another size than we think: Printumo would crop it without telling us.
  if (image.width !== widthPx || Math.abs(image.height - heightPx) > 1)
    throw new Error(`Printbestand heeft ${image.width} × ${image.height} px in plaats van ${widthPx} × ${heightPx}.`);
  const bytes = new Uint8Array(image.asPng());
  if (bytes.length > PNG_MAX_BYTES) throw new Error('Printbestand is groter dan 150 MB.');
  return { bytes, widthPx: image.width, heightPx: image.height };
}

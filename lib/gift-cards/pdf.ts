import fs from 'node:fs';
import path from 'node:path';
import * as fontkit from 'fontkit';
import PDFDocument from 'pdfkit';
import SVGtoPDF from 'svg-to-pdfkit';
import type { GiftCard } from '@/db/schema';
import { formatDay } from '@/lib/gift-card';
import { formatEuro } from '@/lib/pricing';
import { SLOGAN } from '@/lib/site';

/**
 * The gift card as a PDF (phase 18): A5 landscape, in the house style, also fine on an A4 home printer. Made from the
 * database every time, never stored.
 * Docs: https://pdfkit.org/docs/text.html
 */
const PUBLIC = path.join(process.cwd(), 'public');
const FONTS = {
  regular: 'Inter-400.ttf',
  bold: 'Inter-700.ttf',
  title: 'Montserrat-800.ttf',
} as const;

const INK = '#16213a';
const MUTED = '#5a6275';
const YELLOW = '#ffd400';
const PAPER = '#f7f5f0';

/** Leaves out characters our fonts do not have (such as emoji): they would print as empty boxes. */
function printable(text: string, file: Buffer): string {
  const font = fontkit.create(file) as fontkit.Font;
  return [...text]
    .filter((c) => font.hasGlyphForCodePoint(c.codePointAt(0)!))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * svg-to-pdfkit does not know `paint-order`. The wordmark of the logo uses `paint-order="stroke"`: a yellow outline that
 * the browser paints *under* the letters, to keep them apart from the chevrons. Without support it lands *on top*, and
 * the outlines of the inner parts cut through the A, P, E and R (phase 19). This draws the same thing in two steps the
 * library does know: first the outline alone, then the letters without an outline. Same picture as in the browser.
 * Spec: https://www.w3.org/TR/SVG2/painting.html#PaintOrder
 */
export function withoutPaintOrder(svg: string): string {
  return svg.replace(/<path\b([^>]*?)\s*paint-order="stroke"([^>]*?)\s*\/>/g, (_, before: string, after: string) => {
    const attrs = `${before}${after}`;
    const outline = attrs.replace(/\bfill="[^"]*"/, 'fill="none"');
    const letters = attrs.replace(/\s*\bstroke(-[a-z]+)?="[^"]*"/g, '');
    return `<path${outline}/><path${letters}/>`;
  });
}

export type GiftCardPdfData = Pick<GiftCard, 'amountCents' | 'buyerFirstName' | 'recipientFirstName' | 'message'> & {
  code: string;
  expiresOn: string;
};

export async function renderGiftCardPdf(card: GiftCardPdfData, siteUrl: string): Promise<Uint8Array> {
  const files = Object.fromEntries(
    Object.entries(FONTS).map(([k, f]) => [k, fs.readFileSync(path.join(PUBLIC, 'fonts', f))]),
  ) as Record<keyof typeof FONTS, Buffer>;
  const logo = withoutPaintOrder(fs.readFileSync(path.join(PUBLIC, 'logo', 'taper-logo-op-geel-transparant.svg'), 'utf8'));
  const clean = (s: string) => printable(s, files.regular);

  const doc = new PDFDocument({
    size: 'A5',
    layout: 'landscape',
    margin: 0,
    info: { Title: 'Cadeaubon van Taper', Author: 'Taper' },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((resolve, reject) => {
    doc.on('end', () => resolve());
    doc.on('error', reject);
  });
  for (const [k, f] of Object.entries(files)) doc.registerFont(k, f);

  const W = doc.page.width; // 595
  const H = doc.page.height; // 420
  const M = 36;
  const BAND = 74;
  const BOX = 74;
  const by = H - BOX - 50; // top of the box with the code
  doc.rect(0, 0, W, H).fill(PAPER);
  doc.rect(0, 0, W, BAND).fill(YELLOW);
  // The drawing has some empty space on the left: 7 pt to the left lines it up with the text.
  SVGtoPDF(doc, logo, M - 7, (BAND - 32) / 2, { width: 154, height: 32, preserveAspectRatio: 'xMinYMid meet' });
  doc
    .fillColor(INK)
    .font('title')
    .fontSize(20)
    .text('Cadeaubon', M, BAND / 2 - 12, { width: W - 2 * M, align: 'right' });

  // Left: what it is and for whom. Names shrink when they are long, so nothing runs off the card.
  const COL = 270;
  let y = BAND + 26;
  const line = (font: keyof typeof FONTS, size: number, text: string, colour = INK, gap = 6, maxHeight = 200) => {
    doc.font(font);
    let s = size;
    while (s > 8 && doc.fontSize(s).heightOfString(text, { width: COL }) > maxHeight) s -= 0.5;
    doc.fontSize(s).fillColor(colour).text(text, M, y, { width: COL });
    y = doc.y + gap;
  };
  line('title', 50, formatEuro(card.amountCents), INK, 8, 64);
  // First names only, as on a card you write yourself (phase 19). Cards from before have the whole name there.
  line('bold', 15, `Voor ${clean(card.recipientFirstName)}`, INK, 2, 38);
  line('regular', 12, `Van ${clean(card.buyerFirstName)}`, MUTED, 12, 30);
  const message = card.message ? clean(card.message) : '';
  if (message) line('regular', 13, `“${message}”`, INK, 12, by - 10 - y);

  // Right: how to use it.
  const X = M + COL + 24;
  const RW = W - X - M;
  let ry = BAND + 32;
  doc.font('bold').fontSize(12).fillColor(INK).text('Zo gebruik je de bon', X, ry, { width: RW });
  ry = doc.y + 8;
  const host = siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const steps = [
    `Ga naar ${host}/maak en ontwerp een poster van je eigen route.`,
    'Klik op “Bestellen” en vul de code in bij “Kortingscode of cadeaubon”.',
    'Kost je poster minder? Dan blijft de rest op de bon staan. Kost hij meer? Dan betaal je alleen het verschil.',
  ];
  steps.forEach((s, i) => {
    doc
      .font('bold')
      .fontSize(10.5)
      .fillColor(INK)
      .text(`${i + 1}.`, X, ry);
    doc
      .font('regular')
      .fontSize(10.5)
      .text(s, X + 16, ry, { width: RW - 16, lineGap: 1.5 });
    ry = doc.y + 7;
  });

  // Bottom: the code and the last day, the two things you need.
  doc.roundedRect(M, by, W - 2 * M, BOX, 10).fillAndStroke('#ffffff', INK);
  doc
    .font('regular')
    .fontSize(10)
    .fillColor(MUTED)
    .text('Code', M + 20, by + 15);
  doc
    .font('title')
    .fontSize(21)
    .fillColor(INK)
    .text(card.code, M + 20, by + 31, { lineBreak: false });
  doc
    .font('regular')
    .fontSize(10)
    .fillColor(MUTED)
    .text('Geldig tot en met', M, by + 15, { width: W - 2 * M - 20, align: 'right' });
  doc
    .font('bold')
    .fontSize(15)
    .fillColor(INK)
    .text(formatDay(card.expiresOn), M, by + 35, { width: W - 2 * M - 20, align: 'right' });

  doc
    .font('regular')
    .fontSize(9.5)
    .fillColor(MUTED)
    .text(`Taper · ${SLOGAN} · ${host}`, M, H - 32, { width: W - 2 * M, lineBreak: false });
  doc.end();
  await done;
  return new Uint8Array(Buffer.concat(chunks));
}

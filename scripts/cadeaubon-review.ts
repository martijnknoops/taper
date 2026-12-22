/**
 * Review pictures of the gift card PDF for Martijn (phase 19), in docs/review/fase-19/ (not in Git). Local only: no
 * network, no keys, invented names.
 *   npx tsx scripts/cadeaubon-review.ts
 * - cadeaubon-*.png: the PDF as it is made now, drawn by pdf.js in the Playwright browser at 300 dpi;
 * - logo-kaart.png and logo-site.png: the logo strip of the card, and the logo as the site shows it (the SVG in the
 *   browser) at the same size, to compare. Both are also put under each other in logo-vergelijking.png.
 * pdf.js docs: https://mozilla.github.io/pdf.js/examples/
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { renderGiftCardPdf, type GiftCardPdfData } from '@/lib/gift-cards/pdf';

const OUT = path.join(process.cwd(), 'docs', 'review', 'fase-19');
const PDFJS = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'build');
const DPI = 300;

const CARDS: Record<string, GiftCardPdfData> = {
  gewoon: {
    amountCents: 5000,
    buyerFirstName: 'Testkoper',
    recipientFirstName: 'Lotte',
    message: 'Voor je volgende kilometers',
    code: 'TAPER-BON-AB12-CD34',
    expiresOn: '2028-12-18',
  },
  'lange-namen': {
    amountCents: 50000,
    buyerFirstName: 'Anne-Marie Gabriëlle',
    recipientFirstName: 'Maximiliaan-Alexander',
    message: 'Een boodschap van negentig tekens lang, om te zien of alles nog netjes op de bon past.',
    code: 'TAPER-BON-WWWW-MMMM',
    expiresOn: '2028-12-18',
  },
};

/** Serves pdf.js and the PDF to a blank page (file:// cannot load modules) and draws page 1 on a canvas. */
async function pdfToPng(page: Page, pdf: Uint8Array, file: string, clip?: { x: number; y: number; width: number; height: number }) {
  await page.route('http://review.local/**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (name === 'kaart.pdf') return route.fulfill({ body: Buffer.from(pdf), contentType: 'application/pdf' });
    if (name === 'index.html') return route.fulfill({ body: '<!doctype html><body style="margin:0">', contentType: 'text/html' });
    return route.fulfill({ path: path.join(PDFJS, name), contentType: 'text/javascript' });
  });
  await page.goto('http://review.local/index.html');
  await page.evaluate(async (scale) => {
    const lib = await import('http://review.local/pdf.mjs' as string);
    lib.GlobalWorkerOptions.workerSrc = 'http://review.local/pdf.worker.mjs';
    const doc = await lib.getDocument('http://review.local/kaart.pdf').promise;
    const p = await doc.getPage(1);
    const viewport = p.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.style.width = `${canvas.width}px`;
    canvas.style.display = 'block';
    document.body.appendChild(canvas);
    await p.render({ canvas, viewport }).promise;
  }, DPI / 72);
  await page.locator('canvas').screenshot({ path: file });
  if (clip) {
    const sharp = (await import('sharp')).default;
    const buf = await sharp(file).extract({ left: clip.x, top: clip.y, width: clip.width, height: clip.height }).toBuffer();
    fs.writeFileSync(file, buf);
  }
  await page.unroute('http://review.local/**');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 2600, height: 1800 } });
  for (const [name, card] of Object.entries(CARDS)) {
    const pdf = await renderGiftCardPdf(card, 'https://www.taper.be');
    await pdfToPng(page, pdf, path.join(OUT, `cadeaubon-${name}.png`));
    console.log(`✓ cadeaubon-${name}.png`);
  }

  // The logo strip of the card (yellow band, left) at 300 dpi, next to the site logo at the same size.
  const s = DPI / 72;
  const strip = { x: 0, y: 0, width: Math.round(220 * s), height: Math.round(74 * s) };
  const now = await renderGiftCardPdf(CARDS.gewoon!, 'https://www.taper.be');
  await pdfToPng(page, now, path.join(OUT, 'logo-kaart.png'), strip);
  const svg = fs.readFileSync(path.join(process.cwd(), 'public', 'logo', 'taper-logo-op-geel-transparant.svg'), 'utf8');
  await page.setContent(
    `<body style="margin:0;background:#ffd400"><div style="width:${strip.width}px;height:${strip.height}px;display:flex;align-items:center;padding-left:${Math.round(29 * s)}px;box-sizing:border-box">` +
      `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="height:${Math.round(32 * s)}px"></div>`,
  );
  await page.locator('div').screenshot({ path: path.join(OUT, 'logo-site.png') });
  const sharp = (await import('sharp')).default;
  const site = await sharp(path.join(OUT, 'logo-site.png')).toBuffer();
  const card = await sharp(path.join(OUT, 'logo-kaart.png')).toBuffer();
  await sharp({ create: { width: strip.width, height: strip.height * 2, channels: 3, background: '#ffffff' } })
    .composite([{ input: site, top: 0, left: 0 }, { input: card, top: strip.height, left: 0 }])
    .png()
    .toFile(path.join(OUT, 'logo-vergelijking.png'));
  console.log('✓ logo-kaart.png, logo-site.png en logo-vergelijking.png (boven de site, onder de kaart)');
  await browser.close();
  console.log(`Klaar: ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

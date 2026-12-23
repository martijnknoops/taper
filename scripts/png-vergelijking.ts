/**
 * Compares the PNG print file (Printumo) with the PDF print file (Gelato) of the same poster, in docs/review/printumo/
 * (not in Git). Local only: no network, no keys, invented route.
 *   npx tsx scripts/png-vergelijking.ts
 * The PDF (without bleed) is drawn by pdf.js in the Playwright browser on the same number of pixels. Each picture shows
 * PDF, PNG and the difference (black = equal). Also prints time, memory and file size of every PNG.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import type { PosterConfig } from '@/lib/poster/types';
import { renderPosterPdf } from '@/lib/print/pdf';
import { renderPosterPng } from '@/lib/print/png';
import playwrightConfig from '../playwright.config';

const OUT = path.join(process.cwd(), 'docs', 'review', 'printumo');
const PDFJS = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'build');

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(playwrightConfig.use?.launchOptions);
  const cases = (['30x40', '50x70'] as const).flatMap((format) =>
    (['staand', 'liggend'] as const).flatMap((orientation) =>
      (['sportief', 'klassiek', 'strak'] as const).map((font) => ({ format, orientation, font })),
    ),
  );
  // Three at a time: a 50 × 70 poster is about 200 MB of pixels in the browser and in Node.
  const worker = async () => {
    for (let next = cases.shift(); next; next = cases.shift()) {
      const { format, orientation, font } = next;
      const base = demoPosterConfig('half', { profile: true, kms: true });
      const config: PosterConfig = {
        ...base,
        orientation,
        options: { ...base.options, font },
        texts: { ...base.texts, name: 'Noor Voorbeeld', msg: 'Elke meter verdiend, één voor één.' },
      };
      const t = Date.now();
      const png = await renderPosterPng(config, format, 'test');
      const ms = Date.now() - t;
      const pdf = await renderPosterPdf(config, format, 0, 'test');

      const page = await browser.newPage();
      await page.route('http://review.local/**', (route) => {
        const name = new URL(route.request().url()).pathname.slice(1);
        if (name === 'poster.pdf')
          return route.fulfill({ body: Buffer.from(pdf.bytes), contentType: 'application/pdf' });
        if (name === 'index.html') return route.fulfill({ body: '<!doctype html>', contentType: 'text/html' });
        return route.fulfill({ path: path.join(PDFJS, name), contentType: 'text/javascript' });
      });
      await page.goto('http://review.local/index.html');
      const data = await page.evaluate(async (width) => {
        const lib = await import('http://review.local/pdf.mjs' as string);
        lib.GlobalWorkerOptions.workerSrc = 'http://review.local/pdf.worker.mjs';
        const p = await (await lib.getDocument('http://review.local/poster.pdf').promise).getPage(1);
        const viewport = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width });
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = Math.round(viewport.height);
        await p.render({ canvas, viewport }).promise;
        return canvas.toDataURL('image/png');
      }, png.widthPx);
      await page.close();

      const size = {
        width: orientation === 'staand' ? 900 : 1200,
        height: orientation === 'staand' ? 1200 : 900,
        fit: 'inside' as const,
      };
      const a = await sharp(Buffer.from(data.split(',')[1]!, 'base64'))
        .removeAlpha()
        .resize(size)
        .png()
        .toBuffer();
      const meta = await sharp(a).metadata();
      const b = await sharp(png.bytes).removeAlpha().resize(meta.width, meta.height, { fit: 'fill' }).png().toBuffer();
      const diff = await sharp(a)
        .composite([{ input: b, blend: 'difference' }])
        .png()
        .toBuffer();
      const mean = (await sharp(diff).stats()).channels.slice(0, 3).reduce((s, c) => s + c.mean, 0) / 3 / 2.55;
      const file = `${format}-${orientation}-${font}.png`;
      await sharp({ create: { width: meta.width! * 3 + 40, height: meta.height!, channels: 3, background: '#888' } })
        .composite([a, b, diff].map((input, i) => ({ input, left: i * (meta.width! + 20), top: 0 })))
        .png()
        .toFile(path.join(OUT, file));
      console.log(
        `${file}: ${png.widthPx} × ${png.heightPx} px, ${(png.bytes.length / 1e6).toFixed(1)} MB, ${ms} ms, verschil ${mean.toFixed(2)} %, piekgeheugen ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`,
      );
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

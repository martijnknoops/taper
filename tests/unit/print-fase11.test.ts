import { describe, expect, it, vi } from 'vitest';
import { productKey, GELATO_PRODUCT_UIDS } from '@/lib/integrations/print/products';
import { renderPosterPdf } from '@/lib/print/pdf';
import { STAGES, TRIATHLON, multiConfig } from './fixtures';

// Zone 3 is parked for visitors (lib/features.ts), but its code stays tested: the switch is on in this file.
vi.mock('@/lib/features', () => ({ ZONE3_ENABLED: true }));

const MM = 72 / 25.4;

describe('vector-PDF staand en liggend, Zone 2 en Zone 3 met meerdere routes', () => {
  for (const collection of ['zone2', 'zone3'] as const)
    for (const orientation of ['staand', 'liggend'] as const)
      it(`${collection}, ${orientation}: exact formaat plus 4 mm afloop, vectoren en ingesloten letters`, async () => {
        const tri = await multiConfig(TRIATHLON, 'onderdelen', { collection, orientation });
        const stages = await multiConfig(STAGES, 'etappes', { collection, orientation, layout: 'raster', zone3: { style: 'ringen', lines: 60 } });
        for (const [format, w, h] of [
          ['30x40', 300, 400],
          ['50x70', 500, 700],
        ] as const) {
          for (const config of [tri, stages]) {
            const pdf = await renderPosterPdf(config, format, 4, 'test');
            const [pw, ph] = orientation === 'liggend' ? [h, w] : [w, h];
            expect(pdf.widthPt).toBeCloseTo((pw + 8) * MM, 3);
            expect(pdf.heightPt).toBeCloseTo((ph + 8) * MM, 3);
            const text = Buffer.from(pdf.bytes).toString('latin1');
            const box = text.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)!;
            expect(Number(box[1])).toBeCloseTo((pw + 8) * MM, 1);
            expect(Number(box[2])).toBeCloseTo((ph + 8) * MM, 1);
            expect(text).toContain('/FontFile2');
            expect(text).not.toContain('/Subtype /Image');
          }
        }
      });
});

describe('printproducten', () => {
  it('Zone 2 en Zone 3 delen de sleutels; liggend heeft eigen sleutels; alle 32 ingevuld, lijsten in de Ready-to-hang-familie', () => {
    expect(productKey('30x40', 'mat', 'zwart')).toBe('30x40-mat-zwart');
    expect(productKey('30x40', 'mat', 'zwart', 'liggend')).toBe('30x40-mat-zwart-liggend');
    expect(productKey('50x70', 'zijdeglans', 'eiken', 'liggend')).toBe('50x70-zijdeglans-eik-liggend');
    expect(Object.keys(GELATO_PRODUCT_UIDS)).toHaveLength(32);
    for (const [k, v] of Object.entries(GELATO_PRODUCT_UIDS)) {
      expect(v, k).not.toBe('TODO');
      if (k.includes('geen-lijst')) expect(v, k).toMatch(/^flat_/);
      else expect(v, k).toMatch(/^frame_and_poster_mounted_product_/);
    }
  });
});

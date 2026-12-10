import { describe, expect, it } from 'vitest';
import { renderPoster, wrapText, FAMILIES } from '@/lib/poster/render';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { POSTER_STYLES } from '@/lib/poster/types';

describe('posterweergave', () => {
  it('maakt voor elke stijl en elk formaat een geldige SVG op het juiste formaat', () => {
    for (const style of POSTER_STYLES)
      for (const [w, h] of [
        [300, 400],
        [500, 700],
      ] as const) {
        const { svg, layout } = renderPoster(demoPosterConfig('half', { style, profile: true, kms: true }), { widthMm: w, heightMm: h });
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg).toContain(`width="${w}mm" height="${h}mm"`);
        expect(layout.overflow).toBe(false);
        expect(svg).not.toMatch(/var\(|color-mix|<pattern/); // only features the PDF converter supports
      }
  });

  it('voegt de afloopmarge toe rond het formaat', () => {
    const { svg } = renderPoster(demoPosterConfig('ten'), { widthMm: 300, heightMm: 400, bleedMm: 4 });
    expect(svg).toContain('width="308mm" height="408mm"');
  });

  it('ontsnapt tekst van de klant (geen HTML-injectie)', () => {
    const cfg = demoPosterConfig('ten', {}, { title: '<script>alert(1)</script>', name: 'A & B' });
    const { svg } = renderPoster(cfg, { widthMm: 300, heightMm: 400 });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('A &amp; B');
  });

  it('breekt lange tekst af binnen de breedte', () => {
    const role = { key: 'inter400' as const, family: FAMILIES.inter, weight: 400 };
    const lines = wrapText('woord '.repeat(60), role, 29, 830);
    expect(lines.length).toBeGreaterThan(2);
  });
});

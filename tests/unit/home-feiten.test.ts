import { describe, expect, it } from 'vitest';
import { homeFacts } from '@/lib/home-facts';
import { PRICES, formatEuro } from '@/lib/pricing';

describe('homepage: vier korte feiten in het bovenste blok', () => {
  it('prijs en levertermijn komen uit lib/pricing.ts en lib/delivery.ts', () => {
    expect(homeFacts({ text: 'x', minDays: 7, maxDays: 14 })).toEqual([
      `Vanaf ${formatEuro(PRICES.poster['30x40'])}`,
      '30 × 40 of 50 × 70 cm',
      'Met of zonder houten lijst',
      'Gratis geleverd in België en Nederland, binnen 14 dagen',
    ]);
  });

  it('zonder algemene levertermijn: geen aantal dagen', () => {
    expect(homeFacts(null)[3]).toBe('Gratis geleverd in België en Nederland');
  });

  it('"vanaf" is de laagste posterprijs, ook als de volgorde of de bedragen veranderen', () => {
    const prices = { ...PRICES, poster: { '30x40': 6000, '50x70': 3900 } };
    expect(homeFacts(null, prices)[0]).toBe(`Vanaf ${formatEuro(3900)}`);
  });

  it('niet "gratis" zodra verzending naar een land iets kost', () => {
    const prices = { ...PRICES, shipping: { BE: 0, NL: 495 } };
    expect(homeFacts({ text: 'x', minDays: 7, maxDays: 10 }, prices)[3]).toBe('Geleverd in België en Nederland, binnen 10 dagen');
  });

  it('geen em-dashes', () => {
    expect(homeFacts().join(' ')).not.toContain('—');
  });
});

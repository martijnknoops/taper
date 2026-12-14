import { describe, expect, it } from 'vitest';
import { formatEuro, fromMollieAmount, priceBreakdown, toMollieAmount, unitPriceCents } from '@/lib/pricing';

describe('prijzen (briefing punt 5)', () => {
  it('posters en ingelijste posters', () => {
    expect(unitPriceCents({ format: '30x40', paper: 'mat', frame: 'geen' })).toBe(3900);
    expect(unitPriceCents({ format: '30x40', paper: 'mat', frame: 'zwart' })).toBe(8900);
    expect(unitPriceCents({ format: '50x70', paper: 'mat', frame: 'geen' })).toBe(4900);
    expect(unitPriceCents({ format: '50x70', paper: 'mat', frame: 'eiken' })).toBe(11900);
  });
  it('zijdeglans kost € 5 extra', () => {
    expect(unitPriceCents({ format: '50x70', paper: 'zijdeglans', frame: 'wit' })).toBe(12400);
    const b = priceBreakdown({ format: '30x40', paper: 'zijdeglans', frame: 'geen' });
    expect(b.totalCents).toBe(4400);
    expect(b.lines).toHaveLength(2);
  });
  it('bedragen voor Mollie: string met twee decimalen', () => {
    expect(toMollieAmount(3900)).toEqual({ currency: 'EUR', value: '39.00' });
    expect(toMollieAmount(12405)).toEqual({ currency: 'EUR', value: '124.05' });
    expect(fromMollieAmount('124.05')).toBe(12405);
    expect(fromMollieAmount('124.5')).toBeNull();
    expect(() => toMollieAmount(0)).toThrow();
    expect(() => toMollieAmount(10.5)).toThrow();
  });
  it('euro in het Nederlands', () => {
    // Non-breaking space: "€" and the amount stay on one line (phase 12).
    expect(formatEuro(3900)).toBe('€\u00a039');
    expect(formatEuro(4450)).toBe('€\u00a044,50');
  });
});

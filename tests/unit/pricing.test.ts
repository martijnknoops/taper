import { describe, expect, it } from 'vitest';
import { formatEuro, frameSurchargeCents, frameSurchargeText, fromMollieAmount, priceBreakdown, toMollieAmount, unitPriceCents } from '@/lib/pricing';

describe('prijzen (briefing punt 5)', () => {
  it('posters en ingelijste posters', () => {
    // Price brief 14 December 2026.
    expect(unitPriceCents({ format: '30x40', paper: 'mat', frame: 'geen' })).toBe(4500);
    expect(unitPriceCents({ format: '30x40', paper: 'mat', frame: 'zwart' })).toBe(8900);
    expect(unitPriceCents({ format: '50x70', paper: 'mat', frame: 'geen' })).toBe(5500);
    expect(unitPriceCents({ format: '50x70', paper: 'mat', frame: 'eiken' })).toBe(14900);
  });
  it('zijdeglans kost hetzelfde als mat, zonder regel "+ € 0" in het overzicht', () => {
    expect(unitPriceCents({ format: '50x70', paper: 'zijdeglans', frame: 'wit' })).toBe(14900);
    const b = priceBreakdown({ format: '30x40', paper: 'zijdeglans', frame: 'geen' });
    expect(b.totalCents).toBe(4500);
    expect(b.lines).toHaveLength(1);
  });
  it('meerdere routes kosten hetzelfde als één route, zonder extra regel', () => {
    const b = priceBreakdown({ format: '50x70', paper: 'mat', frame: 'zwart', multiRoute: true });
    expect(b.totalCents).toBe(14900);
    expect(b.lines.map((l) => l.label)).toEqual(['Poster 50 × 70 cm, ingelijst (zwart hout)']);
  });
  it('meerprijs van een lijst, berekend uit de prijzen: + € 44 en + € 94', () => {
    expect(frameSurchargeCents('30x40')).toBe(4400);
    expect(frameSurchargeCents('50x70')).toBe(9400);
    expect(frameSurchargeText('30x40')).toBe('+\u00a0€\u00a044');
    expect(frameSurchargeText('50x70')).toBe('+\u00a0€\u00a094');
  });
  it('verzending naar België en Nederland is inbegrepen', () => {
    expect(priceBreakdown({ format: '30x40', paper: 'mat', frame: 'geen' }, 'BE').shippingCents).toBe(0);
    expect(priceBreakdown({ format: '30x40', paper: 'mat', frame: 'geen' }, 'NL').shippingCents).toBe(0);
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

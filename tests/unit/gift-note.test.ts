import { describe, expect, it } from 'vitest';
import { GIFT_NOTE_AVAILABLE } from '@/lib/gift-note';

describe('boodschap voor de ontvanger', () => {
  it('staat uit tot het bedankkaartje van Gelato gebouwd is (docs/lancering.md)', () => {
    expect(GIFT_NOTE_AVAILABLE).toBe(false);
  });
});

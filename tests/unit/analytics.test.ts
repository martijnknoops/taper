import { describe, expect, it } from 'vitest';
import { normalisePath, recordPageView } from '@/lib/analytics/service';
import { resetEnvCache } from '@/lib/env';

describe('analytics zonder cookies', () => {
  it('telt alleen bekende publieke pagina’s, zonder querystring', () => {
    expect(normalisePath('/maak?x=1')).toBe('/maak');
    expect(normalisePath('/zone-2/')).toBe('/zone-2');
    expect(normalisePath('/beheer/bestellingen')).toBeNull();
    expect(normalisePath('/bestelling/TP-2026-00001?t=geheim')).toBeNull();
  });

  it('staat standaard uit en telt dan niets', async () => {
    resetEnvCache();
    expect(await recordPageView('/')).toBe(false);
  });
});

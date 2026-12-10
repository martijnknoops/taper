import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';

describe('omgevingsvariabelen', () => {
  it('draait zonder sleutels alles in mock', () => {
    const e = parseEnv({});
    expect(e.modes).toMatchObject({ shop: 'test', payments: 'mock', email: 'mock', print: 'mock', ai: 'mock', auth: 'mock', storage: 'mock', database: 'pglite' });
  });

  it('valt terug op mock als de modus live staat maar de sleutel ontbreekt', () => {
    const e = parseEnv({ PAYMENTS_MODE: 'live', EMAIL_MODE: 'live', PRINT_MODE: 'live', AI_MODE: 'live', SHOP_MODE: 'live' });
    expect(e.modes).toMatchObject({ shop: 'test', payments: 'mock', email: 'mock', print: 'mock', ai: 'mock' });
    expect(e.warnings.length).toBeGreaterThanOrEqual(4);
  });

  it('weigert een Mollie-sleutel die niet bij de modus past', () => {
    expect(parseEnv({ PAYMENTS_MODE: 'live', MOLLIE_API_KEY: 'test_abc' }).modes.payments).toBe('mock');
    expect(parseEnv({ PAYMENTS_MODE: 'test', MOLLIE_API_KEY: 'live_abc' }).modes.payments).toBe('mock');
    expect(parseEnv({ PAYMENTS_MODE: 'test', MOLLIE_API_KEY: 'test_abc' }).modes.payments).toBe('test');
  });

  it('toont nooit een sleutelwaarde in waarschuwingen of fouten', () => {
    const secret = 'test_SUPERGEHEIM123';
    const e = parseEnv({ PAYMENTS_MODE: 'live', MOLLIE_API_KEY: secret });
    expect(JSON.stringify(e.warnings)).not.toContain(secret);
    try {
      parseEnv({ PAYMENTS_MODE: 'kapot', MOLLIE_API_KEY: secret });
      expect.unreachable();
    } catch (err) {
      expect(String(err)).not.toContain(secret);
    }
  });

  it('behandelt lege strings als niet ingesteld', () => {
    const e = parseEnv({ RESEND_API_KEY: '', EMAIL_MODE: 'live', ADMIN_EMAILS: ' A@x.be , b@y.nl ,' });
    expect(e.modes.email).toBe('mock');
    expect(e.ADMIN_EMAILS).toEqual(['a@x.be', 'b@y.nl']);
  });
});

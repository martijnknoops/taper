import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '@/db/client';
import { rateLimits } from '@/db/schema';
import { requestCodeAction, verifyCodeAction } from '@/app/beheer/actions';
import { resetEnvCache } from '@/lib/env';
import { DEV_CODE, DEV_COOKIE, readDevSession } from '@/lib/integrations/auth/mock';

const jar = vi.hoisted(() => new Map<string, string>());
const sb = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn() }));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9' }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: sb }) }));

const ADMIN = 'beheer@taper.test';
const form = (data: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
};
const verify = (code: string, email = ADMIN, sentAt = Date.now()) => verifyCodeAction({}, form({ email, code, sentAt: String(sentAt) }));

beforeEach(async () => {
  jar.clear();
  vi.resetAllMocks();
  vi.stubEnv('ADMIN_EMAILS', ADMIN);
  resetEnvCache();
  await (await getDb()).delete(rateLimits);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetEnvCache();
});

describe('inlogcode met de nep-login', () => {
  it('elk adres krijgt dezelfde tweede stap', async () => {
    for (const email of [ADMIN, 'vreemd@voorbeeld.test'])
      expect(await requestCodeAction({}, form({ email }))).toEqual({ email, sentAt: expect.any(Number) });
  });

  it('een ongeldig adres blijft op stap 1', async () => {
    expect(await requestCodeAction({}, form({ email: 'geen-adres' }))).toEqual({ error: 'Vul een geldig e-mailadres in.' });
  });

  it('de juiste code logt in, ook met een spatie erin', async () => {
    await expect(verify('123 456')).rejects.toThrow('REDIRECT /beheer/bestellingen');
    expect(await readDevSession(jar.get(DEV_COOKIE))).toBe(ADMIN);
  });

  it('een foute code logt niet in', async () => {
    expect((await verify('000000')).error).toMatch(/klopt niet/);
    expect(jar.size).toBe(0);
  });

  it('een adres buiten ADMIN_EMAILS krijgt met de juiste code hetzelfde antwoord als bij een foute code', async () => {
    const wrong = await verify('000000');
    const stranger = await verify(DEV_CODE, 'vreemd@voorbeeld.test');
    expect(stranger.error).toBe(wrong.error);
    expect(jar.size).toBe(0);
  });

  it('een lege ADMIN_EMAILS laat niemand binnen', async () => {
    vi.stubEnv('ADMIN_EMAILS', '');
    resetEnvCache();
    expect((await verify(DEV_CODE)).error).toBeTruthy();
    expect(jar.size).toBe(0);
  });

  it('na 10 foute codes helpt ook de juiste code niet meer', async () => {
    for (let i = 0; i < 10; i++) await verify('000000');
    expect((await verify(DEV_CODE)).error).toMatch(/Te veel pogingen/);
    expect(jar.size).toBe(0);
  });

  it('op Vercel werkt de vaste code nooit', async () => {
    vi.stubEnv('VERCEL', '1');
    expect((await verify(DEV_CODE)).error).toBeTruthy();
    expect(jar.size).toBe(0);
  });
});

describe('inlogcode met Supabase (nagebootst)', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://voorbeeld.supabase.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'nep');
    resetEnvCache();
  });

  it('vraagt een code alleen voor een beheerder, en maakt nooit een account aan', async () => {
    sb.signInWithOtp.mockResolvedValue({ error: null });
    await requestCodeAction({}, form({ email: 'vreemd@voorbeeld.test' }));
    expect(sb.signInWithOtp).not.toHaveBeenCalled();
    await requestCodeAction({}, form({ email: ADMIN }));
    expect(sb.signInWithOtp).toHaveBeenCalledWith({ email: ADMIN, options: expect.objectContaining({ shouldCreateUser: false }) });
  });

  it.each([
    ['123456', '123456'],
    ['12345678', '12345678'],
    ['1234 5678', '12345678'],
    [' 1 2 3 4 5 6 7 8 9 0 ', '1234567890'],
  ])('aanvaardt een code van 6 tot 10 cijfers, met of zonder spaties: "%s"', async (typed, token) => {
    sb.verifyOtp.mockResolvedValue({ data: { session: {}, user: { email: ADMIN } }, error: null });
    await expect(verify(typed)).rejects.toThrow('REDIRECT /beheer/bestellingen');
    expect(sb.verifyOtp).toHaveBeenCalledWith({ email: ADMIN, token, type: 'email' });
  });

  it.each(['', '12345', '12345678901', '1234567a', '1234-5678'])('weigert "%s" zonder Supabase aan te spreken', async (typed) => {
    expect((await verify(typed)).error).toMatch(/geen geldige code/);
    expect(sb.verifyOtp).not.toHaveBeenCalled();
  });

  it('controleert de code met type email en logt in', async () => {
    sb.verifyOtp.mockResolvedValue({ data: { session: {}, user: { email: ADMIN } }, error: null });
    await expect(verify('424242')).rejects.toThrow('REDIRECT /beheer/bestellingen');
    expect(sb.verifyOtp).toHaveBeenCalledWith({ email: ADMIN, token: '424242', type: 'email' });
  });

  it('een adres buiten ADMIN_EMAILS komt niet eens bij Supabase', async () => {
    expect((await verify('424242', 'vreemd@voorbeeld.test')).error).toMatch(/klopt niet/);
    expect(sb.verifyOtp).not.toHaveBeenCalled();
  });

  it('een sessie op een ander adres wordt meteen afgesloten', async () => {
    sb.verifyOtp.mockResolvedValue({ data: { session: {}, user: { email: 'ander@voorbeeld.test' } }, error: null });
    expect((await verify('424242')).error).toMatch(/geen toegang/);
    expect(sb.signOut).toHaveBeenCalled();
  });

  it.each([
    ['foute code', { code: 'otp_expired', status: 403 }, 0, /klopt niet/],
    ['code van meer dan een uur oud', { code: 'otp_expired', status: 403 }, 3600_000, /verlopen/],
    ['te veel pogingen', { code: 'over_request_rate_limit', status: 429 }, 0, /Te veel pogingen/],
    ['storing', { name: 'AuthRetryableFetchError', status: 0 }, 0, /lukt nu even niet/],
  ])('%s: duidelijke melding, en de code staat nergens in de logs', async (_name, error, age, message) => {
    const logs = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    sb.verifyOtp.mockResolvedValue({ data: { session: null, user: null }, error });
    const state = await verify('424242', ADMIN, Date.now() - age);
    expect(state.error).toMatch(message);
    expect(JSON.stringify(state)).not.toContain('424242');
    expect(JSON.stringify(logs.map((l) => l.mock.calls))).not.toContain('424242');
    expect(JSON.stringify(await (await getDb()).select().from(rateLimits))).not.toContain('424242');
  });
});

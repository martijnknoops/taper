import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, allowedTargets, assertTransition, canTransition, type Actor } from '@/lib/orders/status';

const ACTORS: Actor[] = ['mollie', 'system', 'print', 'admin', 'customer'];

describe('statusovergangen', () => {
  it('alleen Mollie kan een bestelling op betaald zetten, en alleen vanuit wacht_op_betaling', () => {
    for (const from of ORDER_STATUSES)
      for (const actor of ACTORS) {
        const ok = canTransition(from, 'betaald', actor);
        expect(ok).toBe(from === 'wacht_op_betaling' && actor === 'mollie');
      }
  });

  it('de normale weg is volledig toegestaan', () => {
    expect(canTransition('concept', 'wacht_op_betaling', 'customer')).toBe(true);
    expect(canTransition('wacht_op_betaling', 'betaald', 'mollie')).toBe(true);
    expect(canTransition('betaald', 'printbestand_klaar', 'system')).toBe(true);
    expect(canTransition('printbestand_klaar', 'bij_drukker_concept', 'print')).toBe(true);
    expect(canTransition('bij_drukker_concept', 'in_productie', 'print')).toBe(true);
    expect(canTransition('in_productie', 'verzonden', 'print')).toBe(true);
    expect(canTransition('verzonden', 'geleverd', 'print')).toBe(true);
  });

  it('mislukt en verlopen kunnen opnieuw betalen', () => {
    expect(canTransition('betaling_mislukt', 'wacht_op_betaling', 'customer')).toBe(true);
    expect(canTransition('verlopen', 'wacht_op_betaling', 'customer')).toBe(true);
  });

  it('terugbetaald is een eindstatus', () => {
    for (const to of ORDER_STATUSES) for (const a of ACTORS) expect(canTransition('terugbetaald', to, a)).toBe(false);
  });

  it('niet-betaalde bestellingen kunnen nooit naar de drukker', () => {
    for (const from of ['concept', 'wacht_op_betaling', 'betaling_mislukt', 'verlopen'] as const)
      for (const a of ACTORS) {
        expect(canTransition(from, 'bij_drukker_concept', a)).toBe(false);
        expect(canTransition(from, 'printbestand_klaar', a)).toBe(false);
      }
  });

  it('drukker_onzeker wordt nooit automatisch opgelost door het systeem', () => {
    expect(allowedTargets('drukker_onzeker', 'system')).toEqual([]);
  });

  it('gooit een fout bij een verboden overgang', () => {
    expect(() => assertTransition('concept', 'verzonden', 'admin')).toThrow(/niet toegestaan/);
  });

  it('elke status heeft regels', () => {
    for (const s of ORDER_STATUSES) expect(() => allowedTargets(s, 'admin')).not.toThrow();
  });
});

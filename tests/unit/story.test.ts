import { describe, expect, it, vi } from 'vitest';
import { checkStory } from '@/lib/story/check';
import { templateStory } from '@/lib/story/template';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { TONES } from '@/lib/poster/types';

const facts = demoPosterConfig('half').facts;

describe('verhaalcontrole', () => {
  it('keurt elk sjabloonverhaal goed (alle tonen, alle voorbeeldroutes)', () => {
    for (const key of ['half', 'ten', 'ride'] as const) {
      const f = demoPosterConfig(key).facts;
      for (const tone of TONES) expect(checkStory(templateStory(f, tone), f)).toEqual({ ok: true, problems: [] });
    }
  });

  it('keurt een tekst met een fout getal af', () => {
    const good = templateStory(facts, 'nuchter');
    const bad = good.replace('21,1 km', '21,7 km');
    expect(bad).not.toBe(good);
    const r = checkStory(bad, facts);
    expect(r.ok).toBe(false);
    expect(r.problems.join()).toMatch(/21,7/);
  });

  it('keurt een andere schrijfwijze van een getal af (bij twijfel sjabloon)', () => {
    expect(checkStory('Je liep 21.1 km.', facts).ok).toBe(false);
  });

  it('keurt uitgeschreven getallen, percentages en links af', () => {
    expect(checkStory('Je liep drie kilometer heel snel.', facts).ok).toBe(false);
    expect(checkStory('Je liep 10% sneller.', facts).ok).toBe(false);
    expect(checkStory('Kijk op https://voorbeeld.test', facts).ok).toBe(false);
  });

  it('staat getallen uit de eigen notitie van de klant toe', () => {
    expect(checkStory('Je derde marathon, startnummer 812.', facts, '', 'startnummer 812').ok).toBe(true);
  });

  it('keurt een te lange tekst af', () => {
    expect(checkStory('a'.repeat(321), facts).ok).toBe(false);
  });
});

describe('AI-verhaal met terugval', () => {
  it('valt terug op het sjabloon als de AI een fout getal schrijft', async () => {
    vi.resetModules();
    vi.doMock('@/lib/integrations/ai', () => ({ ai: () => ({ mode: 'live', writeStory: async () => 'Je liep 21,1 km in 1:40:00. Knap.' }) }));
    const { writeCheckedStory } = await import('@/lib/story/service');
    const r = await writeCheckedStory({ facts, tone: 'nuchter', place: '', note: '' });
    expect(r.source).toBe('sjabloon');
    expect(r.story).toBe(templateStory(facts, 'nuchter'));
    vi.doUnmock('@/lib/integrations/ai');
  });

  it('gebruikt de AI-tekst als alle getallen kloppen', async () => {
    vi.resetModules();
    vi.doMock('@/lib/integrations/ai', () => ({ ai: () => ({ mode: 'live', writeStory: async () => 'Je liep 21,1 km. Km 5 was je snelste.' }) }));
    const { writeCheckedStory } = await import('@/lib/story/service');
    const r = await writeCheckedStory({ facts, tone: 'nuchter', place: '', note: '' });
    expect(r).toEqual({ story: 'Je liep 21,1 km. Km 5 was je snelste.', source: 'ai' });
    vi.doUnmock('@/lib/integrations/ai');
  });

  it('valt terug op het sjabloon als de AI faalt', async () => {
    vi.resetModules();
    vi.doMock('@/lib/integrations/ai', () => ({ ai: () => ({ mode: 'live', writeStory: async () => { throw new Error('time-out'); } }) }));
    const { writeCheckedStory } = await import('@/lib/story/service');
    expect((await writeCheckedStory({ facts, tone: 'kort', place: '', note: '' })).source).toBe('sjabloon');
    vi.doUnmock('@/lib/integrations/ai');
  });

  it('in nepmodus altijd het sjabloon', async () => {
    vi.resetModules();
    const { writeCheckedStory } = await import('@/lib/story/service');
    expect((await writeCheckedStory({ facts, tone: 'trots', place: '', note: '' })).source).toBe('sjabloon');
  });
});

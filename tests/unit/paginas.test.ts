import { describe, expect, it } from 'vitest';
import { PAGES } from '@/app/sitemap';
import { FOOTER_GROUPS, PUBLIC_PAGES } from '@/components/site/nav';
import { COMPANY } from '@/lib/company';

describe('fase 12: pagina\'s, footer en sitemap', () => {
  it('nieuwe pagina\'s staan in de sitemap', () => {
    for (const p of ['/je-route-exporteren', '/contact', '/formaten', '/over', '/verzending-en-retour']) expect(PAGES).toContain(p);
  });

  it('footer heeft drie groepen in de gevraagde volgorde', () => {
    expect(FOOTER_GROUPS.map((g) => g.title)).toEqual(['Shop', 'Hulp', 'Taper']);
    expect(FOOTER_GROUPS[1]!.links.map((l) => l.label)).toEqual(['Route exporteren', 'Vragen', 'Levering en retour', 'Contact']);
  });

  it('sitemap en footer gebruiken dezelfde lijst, zonder dubbels', () => {
    expect(new Set(PUBLIC_PAGES).size).toBe(PUBLIC_PAGES.length);
    expect(PAGES.length).toBe(PUBLIC_PAGES.length);
  });

  it('bedrijfsgegevens zijn niet verzonnen: alles nog leeg tot Martijn ze invult', () => {
    // TODO(Martijn): pas deze test aan zodra je gegevens in lib/company.ts invult.
    expect(Object.values(COMPANY).every((v) => v === null)).toBe(true);
  });
});

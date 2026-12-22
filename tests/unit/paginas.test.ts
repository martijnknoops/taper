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

  it('bedrijfsgegevens zijn ingevuld zoals Martijn ze bevestigde (21 december 2026)', () => {
    expect(COMPANY).toEqual({
      legalName: 'martijnknoops.be BV',
      address: 'Elf-Septemberlaan 54, 3660 Oudsbergen',
      companyNumber: '0671.734.797',
      vat: 'BE0671.734.797',
      email: 'info@taper.be',
      phone: '0032475916609',
      court: 'Ondernemingsrechtbank Antwerpen, afdeling Hasselt',
    });
  });
});

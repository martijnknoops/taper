import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FormatenPage from '@/app/(site)/formaten/page';
import PrivacyPage from '@/app/(site)/privacy/page';
import { PriceTable } from '@/components/site/PriceTable';
import { answerText, faq } from '@/content/vragen';
import { resetEnvCache } from '@/lib/env';
import { shortFactsText, zone2ProductJsonLd } from '@/lib/structured-data';

/** What the site says about paper and printer follows the active printer (docs/opdrachten/printumo-vervolg-2026-12-22.md). */
function use(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  resetEnvCache();
}
afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
});

const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const formaten = () => text(renderToStaticMarkup(createElement(FormatenPage)));
const privacy = () => text(renderToStaticMarkup(createElement(PrivacyPage)));
const faqText = () => faq(false).map((f) => `${f.question} ${answerText(f.answer)}`).join(' ');
const everywhere = () => ({ formaten: formaten(), faq: faqText(), kort: shortFactsText(), gegevens: JSON.stringify(zone2ProductJsonLd('/formaten')) });

const GELATO_PAPER = 'mat Premium-papier van 200 g/m²';
const PRINTUMO_PAPER = '230 g/m² mat fine-art papier';

describe('teksten per drukker', () => {
  it.each([
    ['niets ingesteld', {}],
    ['productie met alleen PRINT_PARTNER=printumo', { PRINT_PARTNER: 'printumo', VERCEL_ENV: 'production' }],
  ])('Gelato: %s', (_name, vars) => {
    use(vars);
    for (const [where, t] of Object.entries(everywhere())) {
      expect(t, where).toContain(GELATO_PAPER);
      expect(t, where).not.toMatch(/230 g|printumo|zijdeglans/i);
    }
    expect(formaten()).toContain('onze drukker Gelato');
    expect(formaten()).toContain('klaar om op te hangen');
    expect(privacy()).toContain('Gelato en zijn productiepartner');
    expect(privacy()).not.toContain('Printumo');
  });

  it.each([
    ['preview', { PRINT_PARTNER: 'printumo' }],
    ['productie, opengezet', { PRINT_PARTNER: 'printumo', PRINTUMO_PRODUCTION: 'ja', VERCEL_ENV: 'production' }],
  ])('Printumo (%s): eigen papier en naam, zonder beloften die we niet kunnen nakijken', (_name, vars) => {
    use(vars);
    for (const [where, t] of Object.entries(everywhere())) {
      expect(t, where).toContain(PRINTUMO_PAPER);
      expect(t, where).not.toMatch(/200 g|gelato|zijdeglans|leverperiode/i);
    }
    const f = formaten();
    expect(f).toContain('onze drukker Printumo');
    expect(f).toContain('met plexiglas, gemaakt in Italië');
    expect(f).not.toMatch(/klaar om op te hangen|vectorbestand|extra rand/);
    expect(text(renderToStaticMarkup(createElement(PriceTable)))).not.toContain('klaar om op te hangen');
    const p = privacy();
    expect(p).toContain('Printumo (drukken en verzenden, een bedrijf uit Nederland)');
    expect(p).toContain('Printumo levert vanuit Nederland.');
    expect(p).toContain('nakijken of Printumo gegevens buiten de EU verwerkt');
    expect(p).not.toContain('Gelato');
  });

  it('geen em-dashes', () => {
    for (const PRINT_PARTNER of ['gelato', 'printumo']) {
      use({ PRINT_PARTNER });
      expect(Object.values(everywhere()).join() + privacy()).not.toContain('—');
    }
  });
});

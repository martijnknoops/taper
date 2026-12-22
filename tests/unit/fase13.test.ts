import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetEnvCache } from '@/lib/env';
import { PAGE_META, pageMetadata, type MetaPath } from '@/lib/page-meta';
import { SITE_URL, SOCIAL_LINKS } from '@/lib/site';
import { PUBLIC_PAGES } from '@/components/site/nav';
import { FORMATS, PRICES, formatEuro, type Format } from '@/lib/pricing';
import { answerText, faq } from '@/content/vragen';
import { faqPageJsonLd, jsonLdString, organizationJsonLd, schemaPrice, shortFactsParagraphs, shortFactsText, zone2ProductJsonLd } from '@/lib/structured-data';
import { GENERAL_DELIVERY } from '@/lib/delivery';
import { llmsText } from '@/lib/llms';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_CAPTION, MAX_PER_PLACE, PLACES, homeMix, altText, fileForWidth, isAiGenerated, placeFromName, sfeerImages, type SfeerManifest } from '@/lib/sfeer';
import { SfeerBeeld } from '@/components/site/Sfeer';
import manifest from '@/content/sfeer-beelden.json';
import { HOME_MIX, SFEER } from '@/content/sfeer';
import { addMissingAlts, cleanName, processSfeer } from '@/scripts/sfeer-verwerken';
import { editorSteps, visibleOptions } from '@/components/editor/steps';
import { EXAMPLE_RACES } from '@/content/wedstrijden';

/**
 * Structured data checks in the spirit of Google's Rich Results Test (which cannot run offline): valid JSON, the
 * required properties per type, and nothing invented (no reviews or ratings).
 * Required properties: https://developers.google.com/search/docs/appearance/structured-data/product-snippet ,
 * .../organization , and schema.org FAQPage (Question.name + acceptedAnswer.text).
 */
type Json = Record<string, unknown>;
function richResultProblems(data: Json): string[] {
  const p: string[] = [];
  const parsed = JSON.parse(jsonLdString(data).replace(/\\u003c/g, '<')) as Json;
  if (parsed['@context'] !== 'https://schema.org') p.push('@context');
  const text = JSON.stringify(parsed);
  if (/aggregateRating|"review"|ratingValue/i.test(text)) p.push('reviews of ratings');
  if (/TODO/i.test(text)) p.push('TODO in de gegevens');
  switch (parsed['@type']) {
    case 'Organization':
      if (!parsed.name) p.push('Organization.name');
      if (typeof parsed.url !== 'string' || !parsed.url.startsWith(SITE_URL)) p.push('Organization.url');
      if (typeof parsed.logo !== 'string' || !/^https:\/\/.+\.(png|jpe?g|webp|svg)$/.test(parsed.logo)) p.push('Organization.logo');
      break;
    case 'Product': {
      if (!parsed.name) p.push('Product.name');
      if (!parsed.image) p.push('Product.image');
      const offers = parsed.offers as Json[];
      if (!Array.isArray(offers) || !offers.length) p.push('Product.offers');
      for (const o of offers ?? []) {
        if (o['@type'] !== 'Offer') p.push('Offer.@type');
        if (typeof o.price !== 'string' || !/^\d+\.\d{2}$/.test(o.price)) p.push(`Offer.price ${String(o.price)}`);
        if (o.priceCurrency !== 'EUR') p.push('Offer.priceCurrency');
        if (typeof o.availability !== 'string' || !o.availability.startsWith('https://schema.org/')) p.push('Offer.availability');
      }
      break;
    }
    case 'FAQPage': {
      const qs = parsed.mainEntity as Json[];
      if (!Array.isArray(qs) || !qs.length) p.push('FAQPage.mainEntity');
      for (const q of qs ?? []) {
        if (q['@type'] !== 'Question' || !q.name) p.push('Question.name');
        const a = q.acceptedAnswer as Json | undefined;
        if (a?.['@type'] !== 'Answer' || !a.text) p.push('Answer.text');
      }
      break;
    }
    default:
      p.push(`onbekend type ${String(parsed['@type'])}`);
  }
  return p;
}

// As after the real launch; during the soft launch this switch is off (tests/unit/kortingscodes.test.ts).
vi.mock('@/lib/features', async (orig) => ({ ...(await orig<typeof import('@/lib/features')>()), SEARCH_ENGINES_ALLOWED: true }));

describe('fase 13 A: socials', () => {
  it('alleen Instagram, Facebook bestaat nog niet en wordt niet getoond', () => {
    expect(SOCIAL_LINKS).toEqual([{ network: 'instagram', label: 'Taper op Instagram', href: 'https://www.instagram.com/taper.be/' }]);
  });
});

describe('fase 13 B: titels, beschrijvingen en canonieke URL', () => {
  const paths = PUBLIC_PAGES as MetaPath[];

  it('elke publieke pagina heeft een titel en beschrijving', () => {
    for (const p of paths) expect(PAGE_META[p], p).toBeDefined();
  });

  it('titels en beschrijvingen zijn uniek en niet te lang', () => {
    const all = Object.values(PAGE_META);
    expect(new Set(all.map((m) => m.title)).size).toBe(all.length);
    expect(new Set(all.map((m) => m.description)).size).toBe(all.length);
    for (const m of all) {
      expect(m.title.length, m.title).toBeLessThanOrEqual(60);
      expect(m.description.length, m.description).toBeGreaterThanOrEqual(40);
      expect(m.description.length, m.description).toBeLessThanOrEqual(170);
    }
  });

  it('canonieke URL en Open Graph op www.taper.be', () => {
    const m = pageMetadata('/vragen');
    expect(m.alternates?.canonical).toBe('https://www.taper.be/vragen');
    expect(m.openGraph).toMatchObject({ url: 'https://www.taper.be/vragen', title: 'Veelgestelde vragen · Taper', locale: 'nl_BE', siteName: 'Taper' });
    expect(pageMetadata('/').alternates?.canonical).toBe('https://www.taper.be/');
    expect(pageMetadata('/').title).toEqual({ absolute: 'Taper: jouw race, aan de muur' });
  });
});

describe('fase 13 B: gestructureerde gegevens (JSON-LD)', () => {
  it('Organization: naam, logo, URL en sameAs met alleen Instagram', () => {
    const o = organizationJsonLd();
    expect(richResultProblems(o)).toEqual([]);
    expect(o.sameAs).toEqual(['https://www.instagram.com/taper.be/']);
  });

  it('Product op /zone-2 en /formaten: prijzen uit lib/pricing.ts, EUR, levering BE en NL, geen reviews', () => {
    for (const path of ['/zone-2', '/formaten'] as const) {
      const prod = zone2ProductJsonLd(path);
      expect(richResultProblems(prod), path).toEqual([]);
      expect(prod.url).toBe(`https://www.taper.be${path}`);
      const prices = prod.offers.map((o) => o.price);
      const formats = Object.keys(FORMATS) as Format[];
      expect(prices).toEqual([...formats.map((f) => schemaPrice(PRICES.poster[f])), ...formats.map((f) => schemaPrice(PRICES.framed[f]))]);
      for (const o of prod.offers) {
        expect(o.eligibleRegion.map((r) => r.name)).toEqual(['BE', 'NL']);
        expect(o.shippingDetails.map((s) => s.shippingDestination.addressCountry)).toEqual(['BE', 'NL']);
        for (const s of o.shippingDetails) expect(s.shippingRate.value).toBe(schemaPrice(PRICES.shipping[s.shippingDestination.addressCountry]));
      }
    }
  });

  it('FAQPage: exact dezelfde vragen en antwoorden als op de pagina', () => {
    const f = faqPageJsonLd();
    expect(richResultProblems(f)).toEqual([]);
    expect(f.mainEntity.map((q) => q.name)).toEqual(faq(false).map((q) => q.question));
    expect(f.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(faq(false).map((q) => answerText(q.answer)));
    expect(f.mainEntity[1]!.acceptedAnswer.text).toContain('lees je in zo haal je je route uit je app. Een koppeling');
  });

  it('"<" kan de script-tag niet sluiten', () => {
    expect(jsonLdString({ a: '</script><script>' })).toBe('{"a":"\\u003c/script>\\u003cscript>"}');
  });

  it('schemaPrice: eurocent naar "39.00"', () => {
    expect(schemaPrice(3900)).toBe('39.00');
    expect(schemaPrice(11950)).toBe('119.50');
    expect(() => schemaPrice(39.5)).toThrow();
  });
});

describe('fase 13 B: korte feitelijke alinea en llms.txt', () => {
  it('prijzen komen uit lib/pricing.ts; als levertijd alleen de algemene termijn uit lib/delivery.ts', () => {
    const full = shortFactsText();
    if (GENERAL_DELIVERY) expect(full.endsWith(GENERAL_DELIVERY.text)).toBe(true);
    const t = shortFactsText(null);
    for (const c of [PRICES.poster['30x40'], PRICES.poster['50x70'], PRICES.framed['30x40'], PRICES.framed['50x70']]) expect(t).toContain(formatEuro(c));
    // Price brief 14 December 2026: no surcharge for zijdeglans, so none is mentioned.
    expect(t).toContain('mat of zijdeglans kost hetzelfde');
    expect(t).not.toContain('extra');
    expect(t).toContain('België en Nederland');
    expect(t).not.toMatch(/werkdag|dagen|levertijd|review|klanten/i);
  });

  it('de alinea\'s van de korte feiten vormen samen exact dezelfde tekst', () => {
    const parts = shortFactsParagraphs();
    expect(parts).toHaveLength(4);
    expect(parts.join(' ')).toBe(shortFactsText());
    expect(parts[3]).toMatch(/^Taper levert in België en Nederland\./);
  });

  it('llms.txt: alle publieke pagina\'s op www.taper.be, zonder TODO', () => {
    const t = llmsText();
    for (const p of PUBLIC_PAGES) expect(t).toContain(`(${p === '/' ? 'https://www.taper.be/' : `https://www.taper.be${p}`})`);
    expect(t).not.toMatch(/TODO|\u00a0/);
  });
});

describe('fase 13 B: sitemap en robots', () => {
  afterEach(() => {
    delete process.env.SITE_MODE;
    delete process.env.SHOP_MODE;
    delete process.env.PAYMENTS_MODE;
    delete process.env.MOLLIE_API_KEY;
    resetEnvCache();
  });

  it('etalage: robots laat crawlen toe (noindex blijft zichtbaar), zonder sitemap', () => {
    process.env.SITE_MODE = 'etalage';
    resetEnvCache();
    expect(robots()).toEqual({ rules: { userAgent: '*', allow: '/' } });
  });

  it('winkel live: alle publieke pagina\'s in de sitemap, beheer en dev niet; robots sluit ze uit', () => {
    // Invented test value, not a key (same as tests/unit/etalage.test.ts).
    Object.assign(process.env, { SHOP_MODE: 'live', PAYMENTS_MODE: 'live', MOLLIE_API_KEY: 'live_voorbeeld' });
    resetEnvCache();
    const urls = sitemap().map((u) => u.url);
    expect(urls).toEqual(PUBLIC_PAGES.map((p) => (p === '/' ? `${SITE_URL}/` : `${SITE_URL}${p}`)));
    expect(urls.join(' ')).not.toMatch(/beheer|\/dev|\/api|bestel/);
    const r = robots();
    expect(r.sitemap).toBe('https://www.taper.be/sitemap.xml');
    expect((r.rules as { disallow: string[] }).disallow).toEqual(expect.arrayContaining(['/beheer', '/dev']));
  });
});

describe('fase 13 B: regionaal', () => {
  it('voorbeeldwedstrijden in België en Nederland, als tekst', () => {
    expect(EXAMPLE_RACES.length).toBeGreaterThanOrEqual(3);
    expect(EXAMPLE_RACES.join(' ')).not.toMatch(/partner|officieel/i);
  });
});

describe('fase 13 C: sfeerbeelden', () => {
  const fake: SfeerManifest = {
    base: '/sfeer',
    images: [
      ...['zone2-g', 'zone2-a', 'zone2-c', 'zone2-b', 'zone2-e', 'zone2-d', 'zone2-f'].map((name) => ({ name, place: 'zone2' as const, width: 2000, height: 2500, widths: [640, 1080] })),
      { name: 'home-2', place: 'home', width: 2400, height: 1350, widths: [640, 1080, 1600, 2048] },
      { name: 'home-1', place: 'home', width: 2400, height: 1350, widths: [640, 1080, 1600, 2048] },
    ],
  };

  it('zonder beelden: niets (de lijst in de repository is leeg tot Martijn foto\'s levert)', () => {
    expect(sfeerImages('home', { base: '/sfeer', images: [] })).toEqual([]);
  });

  it('plaats volgt uit de bestandsnaam; hoogstens 1 / 6 / 1 per plaats, op naam gesorteerd', () => {
    expect(placeFromName('home-woonkamer')).toBe('home');
    expect(placeFromName('zone2-1-gang')).toBe('zone2');
    expect(placeFromName('formaten-muur')).toBe('formaten');
    expect(placeFromName('woonkamer')).toBeNull();
    expect(sfeerImages('zone2', fake).map((i) => i.name)).toEqual(['zone2-a', 'zone2-b', 'zone2-c', 'zone2-d', 'zone2-e', 'zone2-f']);
    expect(sfeerImages('home', fake).map((i) => i.name)).toEqual(['home-1']);
    expect(MAX_PER_PLACE).toEqual({ home: 1, zone2: 6, formaten: 1 });
  });

  it('bestand per gevraagde breedte: de kleinste die breed genoeg is, anders de grootste', () => {
    const i = { name: 'home-1', base: '/sfeer', widths: [640, 1080, 1600, 2048] };
    expect(fileForWidth(i, 600, 'avif')).toBe('/sfeer/home-1-640.avif');
    expect(fileForWidth(i, 1200, 'webp')).toBe('/sfeer/home-1-1600.webp');
    expect(fileForWidth(i, 3840, 'webp')).toBe('/sfeer/home-1-2048.webp');
  });

  it('alt-tekst: een TODO telt als leeg (niet verzonnen)', () => {
    expect(altText('bestaat-niet')).toBe('');
  });

  it('sfeerbeelden: elk beeld in de lijst heeft een regel in content/sfeer.ts; een TODO wordt alt="" (nooit de TODO-tekst)', () => {
    for (const i of (manifest as SfeerManifest).images) {
      expect(SFEER[i.name], `regel voor ${i.name} in content/sfeer.ts`).toBeDefined();
      expect(altText(i.name)).not.toMatch(/TODO/);
    }
  });

  it('AI-beelden: de zes beelden van 15 december staan op aiGegenereerd; elk AI-beeld toont het zichtbare bijschrift', () => {
    const m = manifest as SfeerManifest;
    for (const n of ['zone2-1-de-muur', 'zone2-2-koppenberg', 'zone2-3-oude-kwaremont', 'zone2-4-scheldekaaien', 'zone2-5-vesten-brugge', 'zone2-6-watersportbaan'])
      expect(SFEER[n]?.aiGegenereerd, n).toBe(true);
    const shown = PLACES.flatMap((p) => sfeerImages(p, m));
    expect(shown.length).toBe(m.images.length);
    for (const i of shown) {
      expect(i.aiGegenereerd, i.name).toBe(SFEER[i.name]!.aiGegenereerd);
      const html = renderToStaticMarkup(createElement(SfeerBeeld, { image: i, sizes: '100vw' }));
      if (i.aiGegenereerd) expect(html, i.name).toContain(`<figcaption class="muted mt-1.5 text-[13px]" data-testid="ai-bijschrift">${AI_CAPTION}</figcaption>`);
      else expect(html, i.name).not.toContain(AI_CAPTION);
    }
    expect(AI_CAPTION).toBe('Impressie, gemaakt met AI');
  });

  it('homepage: twee beelden uit HOME_MIX (ook nog in de galerij op /zone-2); ontbreekt er een, dan alleen de poster', () => {
    const m = manifest as SfeerManifest;
    expect(HOME_MIX).toEqual(['zone2-1-de-muur', 'zone2-6-watersportbaan']);
    const mix = homeMix(m)!;
    expect(mix.map((i) => i.name)).toEqual([...HOME_MIX]);
    for (const i of mix) expect(i.aiGegenereerd).toBe(true);
    expect(sfeerImages('zone2', m).map((i) => i.name)).toEqual(expect.arrayContaining([...HOME_MIX]));
    expect(homeMix(m, ['zone2-1-de-muur', 'bestaat-niet'])).toBeNull();
    expect(homeMix({ base: '/sfeer', images: [] })).toBeNull();
  });

  it('AI-vlag: een echte foto (false) krijgt geen bijschrift; een foto zonder regel telt voor de zekerheid als AI', () => {
    expect(isAiGenerated('bestaat-niet')).toBe(true);
    const real = { name: 'home-echt', place: 'home' as const, width: 100, height: 100, widths: [100], base: '/sfeer', alt: 'Echte foto', aiGegenereerd: false };
    expect(renderToStaticMarkup(createElement(SfeerBeeld, { image: real, sizes: '100vw' }))).not.toContain(AI_CAPTION);
  });

  it('sfeerbeelden: bestanden van de lijst bestaan, nooit breder dan het origineel; voorbeeldbeelden staan er niet in', () => {
    const m = manifest as SfeerManifest;
    expect(m.base).toBe('/sfeer');
    for (const i of m.images) {
      expect(Math.max(...i.widths), i.name).toBeLessThanOrEqual(i.width);
      for (const w of i.widths) for (const ext of ['webp', 'avif']) expect(fs.existsSync(`public/sfeer/${i.name}-${w}.${ext}`), `${i.name}-${w}.${ext}`).toBe(true);
    }
    expect(JSON.stringify(m)).not.toMatch(/voorbeeld/);
  });

  it('script: zonder metadata (EXIF, GPS), rechtop, nooit breder dan het origineel; foute namen overgeslagen', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfeer-'));
    const inDir = path.join(dir, 'origineel');
    const outDir = path.join(dir, 'uit');
    fs.mkdirSync(inDir);
    await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#c9b79c' } })
      .withExif({ IFD0: { Make: 'Camera', Copyright: 'iemand' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '50/1 55/1 0/1' } })
      .jpeg()
      .toFile(path.join(inDir, 'Home Woonkamer.JPG'));
    // Orientation 6 = rotate 90° to show upright: the output must be portrait.
    await sharp({ create: { width: 800, height: 600, channels: 3, background: '#b8c4c9' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toFile(path.join(inDir, 'zone2-gedraaid.jpg'));
    await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).png().toFile(path.join(inDir, 'vakantie.png'));
    const { manifest: m, skipped, warnings } = await processSfeer({ inDir, outDir, base: '/sfeer' });

    expect(m.images.map((i) => [i.name, i.place, i.width, i.height, i.widths])).toEqual([
      ['home-woonkamer', 'home', 1200, 800, [640, 1080, 1200]],
      ['zone2-gedraaid', 'zone2', 600, 800, [600]],
    ]);
    expect(skipped).toEqual([expect.stringContaining('vakantie.png')]);
    expect(warnings).toHaveLength(2);
    for (const f of fs.readdirSync(outDir)) {
      const meta = await sharp(path.join(outDir, f)).metadata();
      expect(meta.exif, f).toBeUndefined();
      expect(meta.xmp, f).toBeUndefined();
      expect(meta.orientation ?? 1, f).toBe(1);
    }
    expect((await sharp(path.join(outDir, 'zone2-gedraaid-600.webp')).metadata()).height).toBe(800);

    // A second run without that original removes its files.
    fs.rmSync(path.join(inDir, 'zone2-gedraaid.jpg'));
    await processSfeer({ inDir, outDir, base: '/sfeer' });
    expect(fs.readdirSync(outDir).filter((f) => f.startsWith('zone2'))).toEqual([]);

    // New photos get a TODO alt text, exactly once.
    const alt = path.join(dir, 'sfeer.ts');
    fs.copyFileSync('content/sfeer.ts', alt);
    expect(addMissingAlts(alt, ['home-woonkamer'])).toEqual(['home-woonkamer']);
    expect(addMissingAlts(alt, ['home-woonkamer'])).toEqual([]);
    expect(fs.readFileSync(alt, 'utf8')).toContain("'home-woonkamer': { alt: 'TODO(Martijn): beschrijf wat er op deze foto staat', aiGegenereerd: true },");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('bestandsnamen worden veilig voor een URL', () => {
    expect(cleanName('Zone2 Fietskot Één.JPG')).toBe('zone2-fietskot-een');
  });
});

describe('fase 13 D: stappen van de editor', () => {
  const base = { zone3On: false, multi: false, orientation: 'staand' as const, chooseCollection: false };

  it('Zone 2, één route: zes stappen, kaart en route is stap 5', () => {
    expect(editorSteps(base).map((s) => `${s.number}. ${s.title}`)).toEqual([
      '1. Je route',
      '2. Stijl',
      '3. Je verhaal',
      '4. Teksten',
      '5. Kaart en route',
      '6. Formaat en afwerking',
    ]);
    for (const s of editorSteps(base)) expect(s.hint.length).toBeGreaterThan(10);
  });

  it('Zone 3 aan: geen kaartopties, de stap verdwijnt en de nummering schuift op', () => {
    const steps = editorSteps({ ...base, zone3On: true, chooseCollection: true });
    expect(steps.map((s) => s.id)).toEqual(['route', 'stijl', 'verhaal', 'teksten', 'formaat']);
    expect(steps.at(-1)!.number).toBe(5);
    expect(steps[1]!.title).toBe('Collectie en stijl');
  });

  it('meerdere routes en liggend: de oude verbergregels', () => {
    expect(visibleOptions({ ...base, multi: true })).toMatchObject({ colour: false, kms: false, profile: false, pace: false, width: true, marks: true });
    expect(visibleOptions({ ...base, orientation: 'liggend' }).titlePos).toBe(false);
    expect(editorSteps({ ...base, multi: true, orientation: 'liggend' }).map((s) => s.id)).toContain('kaart');
  });
});

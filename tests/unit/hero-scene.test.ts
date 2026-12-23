import fs from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HERO_OPENING, HERO_PHOTO, HERO_WIDTHS, LIGHTS, heroSrcSet, lightAt } from '@/lib/hero-photo';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { renderPosterSvg } from '@/lib/poster/render';

/** Homepage scene (assignment hero-scene, 23 December 2026). The movement itself: tests/e2e/hero-scene.spec.ts. */
describe('licht volgens het uur', () => {
  it.each([
    [0, 'avond'],
    [5, 'avond'],
    [6, 'ochtend'],
    [10, 'ochtend'],
    [11, 'middag'],
    [16, 'middag'],
    [17, 'avond'],
    [23, 'avond'],
  ])('%i uur: %s', (hour, light) => expect(lightAt(hour)).toBe(light));
});

describe("foto's van de hero", () => {
  it('per uur de juiste foto', () => {
    expect(heroSrcSet(lightAt(8), 'avif')).toContain('/hero/hero-ochtend-1344.avif 1344w');
    expect(heroSrcSet(lightAt(13), 'webp')).toContain('/hero/hero-middag-640.webp 640w');
    expect(heroSrcSet(lightAt(22), 'avif')).toContain('/hero/hero-avond-960.avif 960w');
  });

  it('elk bestand bestaat, met de juiste maat en zonder metadata', async () => {
    for (const light of LIGHTS)
      for (const w of HERO_WIDTHS)
        for (const ext of ['avif', 'webp']) {
          const file = `public/hero/hero-${light}-${w}.${ext}`;
          expect(fs.existsSync(file), file).toBe(true);
          const m = await sharp(file).metadata();
          expect([m.width, m.height], file).toEqual([w, Math.round((w * HERO_PHOTO.height) / HERO_PHOTO.width)]);
          expect([m.exif, m.xmp, m.iptc], file).toEqual([undefined, undefined, undefined]);
        }
  });

  it('de opening heeft ongeveer de verhouding van een poster van 50 × 70', () => {
    expect(Math.abs(HERO_OPENING.width / HERO_OPENING.height - 5 / 7)).toBeLessThan(0.01);
  });
});

describe('poster met replay', () => {
  it('alleen extra kenmerken, verder dezelfde SVG; zonder replay geen spoor ervan', () => {
    const cfg = demoPosterConfig('half', { profile: true });
    const size = { widthMm: 300, heightMm: 400 };
    const plain = renderPosterSvg(cfg, size);
    const marked = renderPosterSvg(cfg, { ...size, replay: true });
    expect(plain).not.toContain('data-replay');
    expect([...marked.matchAll(/ data-replay="(\w+)"/g)].map((m) => m[1]).sort()).toEqual(['hoogte', 'km', 'profiel', 'route', 'tijd']);
    expect(marked.replace(/ data-replay="\w+"/g, '')).toBe(plain);
  });
});

describe('schakelaar HOME_HERO', () => {
  afterEach(() => {
    vi.doUnmock('@/lib/features');
    vi.resetModules();
  });
  async function home(hero: 'klassiek' | 'scene') {
    vi.resetModules();
    vi.doMock('@/lib/features', async (original) => ({ ...(await original<object>()), HOME_HERO: hero }));
    const { default: HomePage } = await import('@/app/(site)/page');
    return renderToStaticMarkup(createElement(HomePage));
  }

  it("'klassiek': de vorige homepage, met feiten en knoppen in de tekst en de poster tussen twee beelden", async () => {
    const html = await home('klassiek');
    expect(html).not.toMatch(/hero-scene|hero-muur|data-replay|Opnieuw afspelen/);
    const order = ['Jouw race, aan de muur.', 'data-testid="home-feiten"', 'href="/maak"', 'href="/cadeau"', 'data-testid="home-mix"', 'data-testid="home-mix-poster"'].map((s) => html.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("'scene': de kamer in middaglicht, zonder het blok met de sfeerbeelden; de rest is gelijk", async () => {
    const [scene, classic] = [await home('scene'), await home('klassiek')];
    expect(scene).toContain('data-licht="middag"');
    expect(scene).toContain('hero-middag-1344.avif');
    expect(scene).not.toMatch(/hero-(ochtend|avond)/);
    expect(scene).toContain('Impressie, gemaakt met AI');
    expect(scene).not.toContain('home-mix');
    expect(scene).toContain('Voorbeeldposter met een verzonnen route en verzonnen gegevens.');
    const rest = (html: string) => html.slice(html.indexOf('Zo werkt het'));
    expect(rest(scene)).toBe(rest(classic));
  });
});

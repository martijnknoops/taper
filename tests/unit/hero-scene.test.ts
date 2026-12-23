import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lightAt } from '@/lib/hero-light';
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

  it("'scene': de getekende muur in middaglicht, zonder het blok met de sfeerbeelden; de rest is gelijk", async () => {
    const [scene, classic] = [await home('scene'), await home('klassiek')];
    expect(scene).toContain('data-licht="middag"');
    expect(scene).not.toContain('home-mix');
    expect(scene).toContain('Voorbeeldposter met een verzonnen route en verzonnen gegevens.');
    const rest = (html: string) => html.slice(html.indexOf('Zo werkt het'));
    expect(rest(scene)).toBe(rest(classic));
  });
});

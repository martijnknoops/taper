import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PUBLIC_PAGES } from '../../components/site/nav';
import { HOME_HERO } from '../../lib/features';
import { layoutAudit } from './layout-audit';

/**
 * Phase 12, part B: layout on every screen. Runs in its own Playwright project ("layout") against the dev server.
 * Widths from the assignment, plus a phone in landscape. Each check runs in light and dark mode.
 * Screenshots (390, 768, 1440 px, light and dark) go to test-results/screens/ (not in Git).
 */
const VIEWPORTS = [
  { w: 320, h: 640 },
  { w: 360, h: 740 },
  { w: 390, h: 844 },
  { w: 414, h: 896 },
  { w: 768, h: 1024 },
  { w: 1024, h: 768 },
  { w: 1280, h: 800 },
  { w: 1440, h: 900 },
  { w: 1920, h: 1080 },
  { w: 844, h: 390, liggend: true },
];
const SCHEMES = ['light', 'dark'] as const;
const isTouch = (v: { w: number; liggend?: boolean }) => v.w < 768 || !!v.liggend;
const F = (name: string) => `tests/fixtures/${name}`;

async function audit(page: Page, label: string) {
  const problems: string[] = [];
  for (const v of VIEWPORTS) {
    await page.setViewportSize({ width: v.w, height: v.h });
    // Let layout settle (fonts, resize observers).
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(50);
    const found = await page.evaluate(layoutAudit, { touch: isTouch(v), minTarget: 44 });
    for (const f of found) problems.push(`${label} @${v.w}×${v.h}: ${f}`);
  }
  return problems;
}

type EditorState = { name: string; setup: (page: Page) => Promise<void> };
const EDITOR_STATES: EditorState[] = [
  { name: 'leeg', setup: async () => {} },
  {
    name: 'een-route',
    setup: async (page) => {
      await page.getByTestId('bestand').setInputFiles(F('loop-10k.gpx'));
      await expect(page.getByTestId('bron')).toContainText('Jouw eigen bestand');
    },
  },
  {
    name: 'meerdere-routes',
    setup: async (page) => {
      await page.getByTestId('routekeuze').getByRole('button', { name: 'Meerdere routes' }).click();
      await page.getByTestId('bestand').setInputFiles(['triatlon-1-zwemmen.gpx', 'triatlon-2-fietsen.gpx', 'triatlon-3-lopen.gpx'].map(F));
      await expect(page.getByTestId('onderdeel')).toHaveCount(3);
    },
  },
  {
    name: 'liggend',
    setup: async (page) => {
      await page.getByTestId('bestand').setInputFiles(F('loop-10k.gpx'));
      await page.getByTestId('richting').getByRole('button', { name: 'Liggend' }).click();
      await expect(page.getByTestId('poster-preview')).toHaveAttribute('data-orientation', 'liggend');
    },
  },
];

for (const scheme of SCHEMES) {
  test.describe(`${scheme === 'light' ? 'licht' : 'donker'}`, () => {
    test.use({ colorScheme: scheme });

    for (const p of PUBLIC_PAGES) {
      test(`layout ${p}`, async ({ page }) => {
        await page.goto(p);
        expect(await audit(page, p)).toEqual([]);
      });
    }

    for (const s of EDITOR_STATES) {
      test(`layout editor (${s.name})`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/maak');
        await s.setup(page);
        expect(await audit(page, `/maak ${s.name}`)).toEqual([]);
      });
    }

    test('layout bestelformulier (cadeau open, met en zonder fouten)', async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/maak');
      await page.getByTestId('bestand').setInputFiles(F('loop-10k.gpx'));
      await expect(page.getByTestId('bron')).toContainText('Jouw eigen bestand');
      await page.getByRole('button', { name: 'Bestellen' }).click();
      await page.getByLabel(/Dit is een cadeau/).check();
      expect(await audit(page, '/bestellen')).toEqual([]);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByRole('button', { name: /Betalen/ }).click();
      await expect(page.locator('#shipping\\.houseNumber-err')).toBeVisible();
      expect(await audit(page, '/bestellen met fouten')).toEqual([]);
      const dir = path.join('test-results', 'screens');
      fs.mkdirSync(dir, { recursive: true });
      for (const w of [320, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.screenshot({ path: path.join(dir, `bestellen-${w}-${scheme}.png`), fullPage: true });
      }
    });

    test('homepage: foto · poster · foto naast elkaar vanaf 768 px, anders onder elkaar; foto\'s niet bijgesneden', async ({ page }) => {
      test.skip(HOME_HERO === 'scene', 'this block is not shown with the scene (lib/features.ts)');
      await page.goto('/');
      const problems: string[] = [];
      for (const v of VIEWPORTS) {
        await page.setViewportSize({ width: v.w, height: v.h });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(50);
        const r = await page.evaluate(() => {
          const box = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)).map((e) => e.getBoundingClientRect());
          const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('[data-testid="home-mix-beeld"] img'));
          return {
            parts: box('[data-testid="home-mix-beeld"], [data-testid="home-mix-poster"]').map((b) => ({ x: b.x, y: b.y, w: b.width })),
            imgs: box('[data-testid="home-mix-beeld"] img').map((b) => ({ w: b.width, h: b.height })),
            poster: box('[data-testid="home-mix-poster"] > :first-child')[0],
            natural: imgs.map((i) => i.naturalWidth / i.naturalHeight || Number(i.getAttribute('width')) / Number(i.getAttribute('height'))),
          };
        });
        const at = `@${v.w}×${v.h}`;
        if (r.parts.length !== 3) problems.push(`${at}: ${r.parts.length} delen in plaats van 3`);
        const [a, p, b] = r.parts as [{ x: number; y: number; w: number }, { x: number; y: number; w: number }, { x: number; y: number; w: number }];
        if (v.w >= 768) {
          if (!(a.x < p.x && p.x < b.x)) problems.push(`${at}: niet naast elkaar in de volgorde foto, poster, foto`);
          const ph = r.poster!.height;
          for (const i of r.imgs) {
            const ratio = ph / i.h;
            if (ratio < 1 || ratio > 1.35) problems.push(`${at}: poster ${Math.round(ph)} px hoog, foto ${Math.round(i.h)} px (verhouding ${ratio.toFixed(2)})`);
          }
        } else if (!(a.y < p.y && p.y < b.y)) problems.push(`${at}: niet onder elkaar in de volgorde foto, poster, foto`);
        r.imgs.forEach((i, k) => {
          if (Math.abs(i.w / i.h - r.natural[k]!) > 0.02) problems.push(`${at}: foto ${k + 1} bijgesneden of vervormd`);
        });
      }
      expect(problems).toEqual([]);
    });

    test('layout testbanner en melding samen op een klein scherm', async ({ page }) => {
      // The notice is set in /beheer; here we only need the markup, so we add one the same way the layout renders it.
      await page.goto('/');
      await page.evaluate(() => {
        const n = document.createElement('div');
        n.setAttribute('role', 'note');
        n.className = 'bg-geel px-4 py-[7px] text-center text-sm font-semibold text-inkt-vast';
        n.textContent = 'Door een drukke periode duurt de levering deze week een paar dagen langer dan normaal. ';
        const a = document.createElement('a');
        a.href = '/vragen';
        a.className = 'text-inkt-vast underline';
        a.textContent = 'Meer info';
        n.append(a);
        document.querySelector('[data-testid="testbanner"]')!.after(n);
      });
      expect(await audit(page, '/ met melding')).toEqual([]);
    });
  });
}

test('screenshots van elke pagina (390, 768, 1440 px; licht en donker)', async ({ page }) => {
  test.setTimeout(15 * 60_000);
  const dir = path.join('test-results', 'screens');
  fs.mkdirSync(dir, { recursive: true });
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const w of [390, 768, 1440]) {
      await page.setViewportSize({ width: w, height: w < 800 ? 844 : 900 });
      for (const p of PUBLIC_PAGES) {
        await page.goto(p);
        await page.evaluate(() => document.fonts.ready);
        const file = `${(p === '/' ? 'home' : p.slice(1)).replace(/\//g, '_')}-${w}-${scheme}.png`;
        await page.screenshot({ path: path.join(dir, file), fullPage: true });
      }
      await page.goto('/maak');
      await page.getByTestId('bestand').setInputFiles(F('loop-10k.gpx'));
      await expect(page.getByTestId('bron')).toContainText('Jouw eigen bestand');
      await page.screenshot({ path: path.join(dir, `maak-route-${w}-${scheme}.png`), fullPage: true });
    }
  }
});

test('editor op een kleine gsm: "Bekijk poster" brengt de poster terug in beeld', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/maak');
  await page.getByRole('heading', { name: '6. Formaat en afwerking' }).scrollIntoViewIfNeeded();
  await expect(page.getByTestId('poster-preview')).not.toBeInViewport();
  await page.getByTestId('bekijk-poster').click();
  await expect(page.getByTestId('poster-preview')).toBeInViewport({ ratio: 0.5 });
  // Desktop: the poster stays next to the controls, no button.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByTestId('bekijk-poster')).toBeHidden();
});

test('menu op mobiel: opent, sluit met Escape en na een klik', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Hoofdmenu' });
  await expect(nav).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(nav.getByRole('link', { name: 'Vragen' })).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();
  await page.getByRole('button', { name: 'Menu' }).click();
  await nav.getByRole('link', { name: 'Vragen' }).click();
  await expect(page).toHaveURL(/\/vragen$/);
  await expect(nav).toBeHidden();
});

test('geen layoutverschuiving bij het laden (CLS < 0,1) op home, editor en formaten', async ({ page }) => {
  for (const p of ['/', '/maak', '/formaten']) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(p);
    await page.evaluate(() => document.fonts.ready);
    const cls = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let total = 0;
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) total += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => resolve(total), 500);
        }),
    );
    expect(cls, p).toBeLessThan(0.1);
  }
});

test('formuliervelden hebben het juiste type en autocomplete', async ({ page }) => {
  await page.goto('/wedstrijden');
  await expect(page.getByLabel('E-mailadres')).toHaveAttribute('type', 'email');
  await expect(page.getByLabel('E-mailadres')).toHaveAttribute('autocomplete', 'email');
  await expect(page.getByLabel('Voornaam')).toHaveAttribute('autocomplete', 'given-name');
  await expect(page.getByLabel('Familienaam')).toHaveAttribute('autocomplete', 'family-name');
});

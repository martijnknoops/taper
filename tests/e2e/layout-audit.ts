/**
 * Layout audit that runs inside the page (phase 12, part B). Returns a list of human-readable problems:
 * - horizontal scrolling, or visible content outside the viewport (body has overflow-x: clip, so scrollWidth alone
 *   would not show it);
 * - overlap between visible text, buttons and form fields (bounding boxes of text runs and interactive elements);
 * - text cut off in buttons, chips and menu links;
 * - touch targets smaller than 44 × 44 px (only when `touch` is true).
 *
 * Deliberate exceptions:
 * - an element and its descendants/ancestors (a label around its field, text inside a button);
 * - a <label> and the field it belongs to (label.control);
 * - elements in a different sticky/fixed layer (the sticky header and the editor's sticky order bar float over content
 *   on purpose; each layer is still checked on its own);
 * - everything inside an <svg> (the poster itself is tested in tests/unit/poster.test.ts);
 * - anything under [data-layout-ignore] (none at the moment);
 * - links inside running text are exempt from the 44 px rule (WCAG 2.5.8 "inline" exception);
 * - content in a horizontally scrollable box (wide tables) may extend past the viewport.
 */
export function layoutAudit(opts: { touch: boolean; minTarget: number }): string[] {
  const issues: string[] = [];
  const de = document.documentElement;
  const vw = de.clientWidth;
  if (de.scrollWidth > vw + 1) issues.push(`horizontaal scrollen: scrollWidth ${de.scrollWidth} > ${vw}`);

  const name = (el: Element) => {
    const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const id = el.id ? `#${el.id}` : '';
    const tid = el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : '';
    return `<${el.tagName.toLowerCase()}${id}${tid}> "${t}"`;
  };
  const ignored = (el: Element) => !!el.closest('svg, [data-layout-ignore], script, style, noscript, template');
  const visible = (el: Element) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    // Visually hidden (skip link, .sr-only): clipped to nothing.
    for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).clip === 'rect(0px, 0px, 0px, 0px)') return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const layerOf = (el: Element): Element | null => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === 'sticky' || p === 'fixed') return e;
    }
    return null;
  };
  const inScroller = (el: Element) => {
    for (let e: Element | null = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const o = getComputedStyle(e).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
    }
    return false;
  };

  type Item = { owner: Element; rects: DOMRect[]; layer: Element | null; kind: 'tekst' | 'bediening' };
  const items: Item[] = [];
  const INTERACTIVE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"]';

  // Text runs: every element with its own (non-whitespace) text nodes, measured per line.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const textRects = new Map<Element, DOMRect[]>();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    const owner = n.parentElement;
    if (!owner || ignored(owner) || !visible(owner)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    textRects.set(owner, [...(textRects.get(owner) ?? []), ...rects]);
  }
  for (const [owner, rects] of textRects) items.push({ owner, rects, layer: layerOf(owner), kind: 'tekst' });
  for (const el of Array.from(document.querySelectorAll(INTERACTIVE))) {
    if (ignored(el) || !visible(el)) continue;
    items.push({ owner: el, rects: [el.getBoundingClientRect()], layer: layerOf(el), kind: 'bediening' });
  }

  // Outside the viewport.
  for (const it of items) {
    if (inScroller(it.owner)) continue;
    for (const r of it.rects) {
      if (r.right > vw + 1 || r.left < -1) {
        issues.push(`buiten beeld (${Math.round(r.left)}–${Math.round(r.right)} van ${vw}): ${name(it.owner)}`);
        break;
      }
    }
  }

  // Overlap.
  const related = (a: Element, b: Element) =>
    a === b || a.contains(b) || b.contains(a) || (a instanceof HTMLLabelElement && a.control === b) || (b instanceof HTMLLabelElement && b.control === a);
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!;
      const b = items[j]!;
      if (a.layer !== b.layer || related(a.owner, b.owner)) continue;
      // An interactive element's own text is measured as its text run too; compare boxes of different elements only.
      if (a.kind === 'bediening' && b.kind === 'tekst' && a.owner.contains(b.owner)) continue;
      let hit = false;
      for (const ra of a.rects) {
        for (const rb of b.rects) {
          const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          // Tight headings (line-height ~1.1) make glyph boxes of adjacent lines touch: ignore slivers.
          if (w > 2 && h > Math.max(2, 0.25 * Math.min(ra.height, rb.height))) hit = true;
        }
      }
      if (hit) {
        const key = `${name(a.owner)} × ${name(b.owner)}`;
        if (!seen.has(key)) issues.push(`overlap: ${key}`);
        seen.add(key);
      }
    }
  }

  // Cut-off text in buttons, chips and menu links.
  for (const el of Array.from(document.querySelectorAll('button, .btn, .chip, nav a, summary'))) {
    if (ignored(el) || !visible(el)) continue;
    const h = el as HTMLElement;
    if (h.scrollWidth > h.clientWidth + 1 && h.clientWidth > 0) issues.push(`afgesneden tekst (${h.scrollWidth} > ${h.clientWidth}): ${name(el)}`);
  }

  // Touch targets.
  if (opts.touch) {
    const inlineInText = (el: Element) => {
      if (getComputedStyle(el).display !== 'inline') return false;
      const parent = el.parentElement;
      if (!parent) return false;
      return Array.from(parent.childNodes).some((c) => c !== el && c.nodeType === Node.TEXT_NODE && c.textContent!.trim().length > 0);
    };
    for (const el of Array.from(document.querySelectorAll(INTERACTIVE))) {
      if (ignored(el) || inlineInText(el)) continue;
      let target: Element = el;
      if (el instanceof HTMLInputElement && ['checkbox', 'radio', 'file'].includes(el.type)) {
        // The visible target is the label around (or for) the input.
        const label = el.closest('label') ?? el.labels?.[0];
        if (!label) continue;
        target = label;
      }
      if (!visible(target)) continue;
      const r = target.getBoundingClientRect();
      if (r.width < opts.minTarget - 0.5 || r.height < opts.minTarget - 0.5)
        issues.push(`aanraakdoel te klein (${Math.round(r.width)}×${Math.round(r.height)}): ${name(target)}`);
    }
  }
  return [...new Set(issues)];
}

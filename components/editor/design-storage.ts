import { withAllowedCollection } from '@/lib/poster/collection';
import type { PosterConfig } from '@/lib/poster/types';
import { PAPER, type ProductChoice } from '@/lib/pricing';

/**
 * The design travels from the editor to the checkout in sessionStorage (this browser tab only).
 * It contains the trimmed, simplified route and the facts, never the original file.
 */
const KEY = 'taper-ontwerp';

export interface StoredDesign {
  config: PosterConfig;
  product: ProductChoice;
}

export function saveDesign(d: StoredDesign) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage full or blocked: checkout will ask to start again */
  }
}

export function loadDesign(): StoredDesign | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as StoredDesign;
    // A stored Zone 3 design while Zone 3 is parked becomes Zone 2 (the server refuses Zone 3 anyway).
    // The same for zijdeglans, which is no longer for sale; the overview shows the paper before the customer pays.
    return { config: withAllowedCollection(d.config), product: { ...d.product, paper: PAPER } };
  } catch {
    return null;
  }
}

/**
 * The discount code (phase 16) or gift card (phase 18) the visitor applied at checkout, kept in this tab only, so it is still there after a trip
 * back to the editor. The checkout checks it again every time. null removes it.
 */
const CODE_KEY = 'taper-kortingscode';

export function saveDiscountCode(code: string | null) {
  try {
    if (code) sessionStorage.setItem(CODE_KEY, code);
    else sessionStorage.removeItem(CODE_KEY);
  } catch {
    /* blocked: the visitor types the code again */
  }
}

export function loadDiscountCode(): string | null {
  try {
    return sessionStorage.getItem(CODE_KEY);
  } catch {
    return null;
  }
}

export function clearDesign() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

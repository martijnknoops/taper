import { withAllowedCollection } from '@/lib/poster/collection';
import type { PosterConfig } from '@/lib/poster/types';
import type { ProductChoice } from '@/lib/pricing';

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
    return { ...d, config: withAllowedCollection(d.config) };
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

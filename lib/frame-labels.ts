import type { Frame } from '@/lib/pricing';

/**
 * Frame names as customers see them. `eiken` is Gelato's "natural-wood": we call it "naturel hout" until Martijn has
 * confirmed which wood Gelato uses (TODO in docs/lancering.md). Internal keys (`eiken`, `-eik`) stay unchanged.
 * This replaces FRAMES[...].label from lib/pricing.ts in every screen, mail and tracking event; lib/pricing.ts itself
 * was deliberately left untouched (instruction 16 December 2026).
 */
export const FRAME_LABELS: Record<Frame, string> = {
  geen: 'Geen lijst',
  zwart: 'Zwart hout',
  eiken: 'Naturel hout',
  wit: 'Wit hout',
};

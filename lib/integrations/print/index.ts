import { env } from '@/lib/env';
import type { PrintProvider } from './types';
import { createGelatoPrint } from './live';
import { mockPrintProvider } from './mock';

export type { PrintProvider, PrintOrderInput, PrintCall, PrintItem, QuoteInput } from './types';

/** Printumo is not built (STAPPENPLAN fase 6); a second partner implements the same PrintProvider. */
export function printProvider(): PrintProvider {
  const e = env();
  if (e.modes.print !== 'mock' && e.GELATO_API_KEY) return createGelatoPrint(e.GELATO_API_KEY, e.modes.print);
  return mockPrintProvider;
}

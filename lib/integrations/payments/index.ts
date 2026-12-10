import { env } from '@/lib/env';
import type { PaymentProvider } from './types';
import { createMolliePayments } from './live';
import { mockPaymentsProvider } from './mock';

export type { PaymentProvider, ProviderPayment, ProviderPaymentStatus, CreatePaymentInput } from './types';

/** Picks mock or Mollie. Without a valid key this is ALWAYS the mock (see lib/env.ts). */
export function payments(): PaymentProvider {
  const e = env();
  if (e.modes.payments !== 'mock' && e.MOLLIE_API_KEY) return createMolliePayments(e.MOLLIE_API_KEY, e.modes.payments);
  return mockPaymentsProvider;
}

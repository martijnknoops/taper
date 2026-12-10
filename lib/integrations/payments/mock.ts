import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { mockPayments } from '@/db/schema';
import { env } from '@/lib/env';
import { toMollieAmount } from '@/lib/pricing';
import type { CreatePaymentInput, PaymentProvider, ProviderPayment, ProviderPaymentStatus } from './types';

/**
 * Fake Mollie. Behaves like the real API: it keeps its own state (table mock_payments),
 * sends customers to a checkout page (/dev/betaling) and calls our webhook with only the id.
 */
const g = globalThis as unknown as { __mockIdem?: Map<string, string> };

function toProvider(row: typeof mockPayments.$inferSelect): ProviderPayment {
  // Like Mollie: an open payment past its expiry is reported as expired.
  const status = row.status === 'open' && row.expiresAt.getTime() < Date.now() ? 'expired' : row.status;
  return {
    id: row.id,
    status: status as ProviderPaymentStatus,
    amount: { value: row.amountValue, currency: row.amountCurrency },
    metadata: row.metadata,
    paidAt: null,
    checkoutUrl: `${env().NEXT_PUBLIC_SITE_URL}/dev/betaling?id=${encodeURIComponent(row.id)}`,
  };
}

export const mockPaymentsProvider: PaymentProvider = {
  mode: 'mock',
  async createPayment(input: CreatePaymentInput) {
    const db = await getDb();
    g.__mockIdem ??= new Map();
    const existing = g.__mockIdem.get(input.idempotencyKey);
    if (existing) {
      const [row] = await db.select().from(mockPayments).where(eq(mockPayments.id, existing));
      if (row) return toProvider(row);
    }
    const id = `tr_mock_${randomBytes(8).toString('hex')}`;
    const amount = toMollieAmount(input.amountCents);
    const [row] = await db
      .insert(mockPayments)
      .values({
        id,
        status: 'open',
        amountValue: amount.value,
        amountCurrency: amount.currency,
        description: input.description,
        redirectUrl: input.redirectUrl,
        webhookUrl: input.webhookUrl,
        metadata: { orderId: input.orderId },
      })
      .returning();
    g.__mockIdem.set(input.idempotencyKey, id);
    return toProvider(row!);
  },
  async getPayment(id: string) {
    const db = await getDb();
    const [row] = await db.select().from(mockPayments).where(eq(mockPayments.id, id));
    return row ? toProvider(row) : null;
  },
  dashboardUrl() {
    return '/dev/betaling';
  },
};

/** Mock-only helpers used by the fake checkout page and by tests. */
export async function getMockPaymentRow(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(mockPayments).where(eq(mockPayments.id, id));
  return row ?? null;
}

export async function setMockPaymentStatus(id: string, status: Exclude<ProviderPaymentStatus, 'pending' | 'authorized'>) {
  const db = await getDb();
  const [row] = await db.update(mockPayments).set({ status }).where(eq(mockPayments.id, id)).returning();
  return row ?? null;
}

/** For tests: tamper with the amount to check that the webhook rejects mismatches. */
export async function setMockPaymentAmount(id: string, value: string) {
  const db = await getDb();
  await db.update(mockPayments).set({ amountValue: value }).where(eq(mockPayments.id, id));
}

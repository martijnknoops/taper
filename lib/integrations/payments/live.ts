import { Client } from 'mollie-api-typescript';
import { toMollieAmount } from '@/lib/pricing';
import type { CreatePaymentInput, PaymentProvider, ProviderPayment, ProviderPaymentStatus } from './types';

/**
 * Mollie Payments API via the official TypeScript SDK.
 * Docs:
 * - https://docs.mollie.com/reference/create-payment
 * - https://docs.mollie.com/reference/get-payment
 * - https://docs.mollie.com/reference/webhooks
 * - https://github.com/mollie/mollie-api-typescript (README, "Idempotency Key")
 * No method is set: Mollie shows the available methods itself.
 */
export function createMolliePayments(apiKey: string, mode: 'test' | 'live'): PaymentProvider {
  const client = new Client({ security: { apiKey } });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const map = (p: any): ProviderPayment => ({
    id: p.id,
    status: p.status as ProviderPaymentStatus,
    amount: { value: p.amount.value, currency: p.amount.currency },
    metadata: p.metadata ?? null,
    paidAt: p.paidAt ?? null,
    checkoutUrl: p.links?.checkout?.href ?? null,
  });

  return {
    mode,
    async createPayment(input: CreatePaymentInput) {
      const p = await client.payments.create({
        idempotencyKey: input.idempotencyKey,
        paymentRequest: {
          amount: toMollieAmount(input.amountCents),
          description: input.description.slice(0, 255),
          redirectUrl: input.redirectUrl,
          webhookUrl: input.webhookUrl,
          metadata: { orderId: input.orderId },
        },
      });
      return map(p);
    },
    async getPayment(id: string) {
      try {
        return map(await client.payments.get({ paymentId: id }));
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return null;
        throw e;
      }
    },
    dashboardUrl(id: string) {
      return `https://my.mollie.com/dashboard/payments/${encodeURIComponent(id)}`;
    },
  };
}

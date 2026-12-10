/** Mollie payment statuses. Docs: https://docs.mollie.com/docs/handling-payment-status */
export type ProviderPaymentStatus = 'open' | 'pending' | 'authorized' | 'paid' | 'canceled' | 'expired' | 'failed';

export interface ProviderPayment {
  id: string;
  status: ProviderPaymentStatus;
  amount: { value: string; currency: string };
  metadata: unknown;
  paidAt: string | null;
  checkoutUrl: string | null;
}

export interface CreatePaymentInput {
  amountCents: number;
  description: string;
  redirectUrl: string;
  webhookUrl: string;
  /** Stored as metadata.orderId; checked again on every webhook. */
  orderId: string;
  /** Prevents duplicate payments when a request is retried. */
  idempotencyKey: string;
}

export interface PaymentProvider {
  readonly mode: 'mock' | 'test' | 'live';
  createPayment(input: CreatePaymentInput): Promise<ProviderPayment>;
  /** Returns null when the provider does not know the id. */
  getPayment(id: string): Promise<ProviderPayment | null>;
  /** Link to the payment in the provider dashboard (for refunds, which happen there). */
  dashboardUrl(id: string): string;
}

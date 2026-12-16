import { randomBytes } from 'node:crypto';
import { buildDraftOrderBody, buildQuoteBody, GELATO_BASE_URL } from './gelato-body';
import type { PrintCall, PrintProvider } from './types';

/** In mock mode a delivery estimate for this postal code fails, to test the fallback. */
export const MOCK_FAILING_POSTAL_CODE = '9999';

/** Invented shipping methods, with dates from today. Only visible while payments are fake too (lib/print/delivery.ts). */
function exampleMethods() {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const method = (uid: string, name: string, type: string, price: number, min: number, max: number) => ({
    shipmentMethodUid: uid,
    name,
    type,
    price,
    currency: 'EUR',
    minDeliveryDays: min,
    maxDeliveryDays: max,
    minDeliveryDate: day(min),
    maxDeliveryDate: day(max),
  });
  return [method('voorbeeld_express', 'Voorbeeld express', 'express', 12.5, 2, 3), method('voorbeeld_normaal', 'Voorbeeld normaal', 'normal', 5, 4, 7)];
}

/**
 * Dry-run: builds the complete Gelato request and returns it as if it were sent. Nothing leaves the machine.
 * The caller logs request + response in print_jobs.
 */
function dry(method: string, path: string, body: unknown, response: Record<string, unknown>): PrintCall {
  return {
    ok: true,
    request: { method, url: `${GELATO_BASE_URL}${path}`, body, dryRun: true },
    response: { dryRun: true, body: response },
    externalId: typeof response.id === 'string' ? response.id : null,
    status: typeof response.fulfillmentStatus === 'string' ? response.fulfillmentStatus : 'ok',
    trackingUrl: null,
    error: null,
    uncertain: false,
  };
}

export const mockPrintProvider: PrintProvider = {
  partner: 'gelato',
  mode: 'mock',
  async quote(input) {
    const call = dry('POST', '/v4/orders:quote', buildQuoteBody(input), {
      quotes: [{ shipmentMethods: exampleMethods() }],
      note: 'Dry-run: geen echte offerte, verzonnen verzendmethodes',
    });
    if (input.orderNumber === 'levertijd' && input.shippingAddress.postalCode === MOCK_FAILING_POSTAL_CODE)
      return { ...call, ok: false, response: null, status: 'fout', error: 'Nagebootste fout' };
    return call;
  },
  async createDraft(input) {
    const id = `gelato_dryrun_${randomBytes(6).toString('hex')}`;
    return dry('POST', '/v4/orders', buildDraftOrderBody(input), { id, orderType: 'draft', fulfillmentStatus: 'draft' });
  },
  async confirmDraft() {
    throw new Error('Bevestigen kan alleen met PRINT_MODE=live');
  },
  async getStatus(externalId) {
    return dry('GET', `/v4/orders/${externalId}`, null, { id: externalId, fulfillmentStatus: 'draft' });
  },
};

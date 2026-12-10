import { randomBytes } from 'node:crypto';
import { buildDraftOrderBody, buildQuoteBody, GELATO_BASE_URL } from './gelato-body';
import type { PrintCall, PrintProvider } from './types';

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
    return dry('POST', '/v4/orders:quote', buildQuoteBody(input), { quotes: [], note: 'Dry-run: geen echte offerte' });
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

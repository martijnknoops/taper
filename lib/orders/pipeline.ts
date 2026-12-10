import { generatePrintFile, createDraftOrder } from '@/lib/print/service';
import { getDb } from '@/db/client';
import { logEvent } from './service';

/**
 * What happens automatically after a payment: print file → quote + draft order at the printer.
 * Confirming the draft as a real order is never automatic (Martijn checks it in /beheer first).
 * Errors are logged in the timeline; nothing is retried automatically.
 */
export async function runAfterPaid(orderId: string): Promise<void> {
  try {
    await generatePrintFile(orderId, 'systeem');
    await createDraftOrder(orderId, 'systeem');
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[na betaling] ${msg}`);
    try {
      await logEvent(await getDb(), { orderId, type: 'actie', actor: 'systeem', reason: `Automatische stap na betaling mislukt: ${msg}. Start ze opnieuw in het beheer.` });
    } catch {
      /* ignore */
    }
  }
}

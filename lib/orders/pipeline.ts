/**
 * What happens automatically after a payment: print file → draft order at the printer (phase 6).
 * Confirming the draft as a real order is never automatic.
 */
export async function runAfterPaid(orderId: string): Promise<void> {
  void orderId; // filled in in phase 6
}

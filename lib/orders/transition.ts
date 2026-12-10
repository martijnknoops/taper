import { changeStatus, type ChangeResult } from './service';
import { notifyStatusChange } from './notifications';
import type { Actor, OrderStatus } from './status';

/** Status change + the mails that belong to it. Use this everywhere except in tests of the raw state machine. */
export async function transition(
  orderId: string,
  to: OrderStatus,
  actor: Actor,
  opts: { actorLabel?: string; reason?: string | null; data?: unknown; expectFrom?: OrderStatus[]; paymentId?: string } = {},
): Promise<ChangeResult> {
  const res = await changeStatus(orderId, to, actor, opts);
  if (res.changed) await notifyStatusChange(res.order, to, { paymentId: opts.paymentId, actor: opts.actorLabel });
  return res;
}

/**
 * Order status machine. All status changes in the app go through `canTransition` / `assertTransition`.
 * Any transition not listed here is impossible.
 */

export const ORDER_STATUSES = [
  'concept',
  'wacht_op_betaling',
  'betaald',
  'printbestand_klaar',
  // Printumo only: it has no drafts, so nothing is sent before the admin confirms (22 December 2026).
  'wacht_op_bevestiging',
  'bij_drukker_concept',
  'in_productie',
  'verzonden',
  'geleverd',
  'betaling_mislukt',
  'verlopen',
  'geannuleerd',
  'drukker_onzeker',
  'terugbetaald',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Who causes the change.
 * - mollie: only after a webhook + fetching the payment via the API (lib/orders/payments.ts)
 * - system: automatic steps (print file generated, payment started)
 * - print: print provider calls and webhooks
 * - admin: manual action in /beheer (always with a reason)
 * - giftcard: an order that is paid completely with a gift card, so without Mollie (phase 18, lib/orders/checkout.ts);
 *   changeStatus() refuses it unless the card really holds the full amount
 */
export type Actor = 'mollie' | 'system' | 'print' | 'admin' | 'customer' | 'giftcard';

/** Actor label of everything that follows from a Mollie payment status. */
export const MOLLIE_ACTOR = 'mollie-webhook';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  concept: 'Concept',
  wacht_op_betaling: 'Wacht op betaling',
  betaald: 'Betaald',
  printbestand_klaar: 'Printbestand klaar',
  wacht_op_bevestiging: 'Wacht op bevestiging',
  bij_drukker_concept: 'Conceptorder bij drukker',
  in_productie: 'In productie',
  verzonden: 'Verzonden',
  geleverd: 'Geleverd',
  betaling_mislukt: 'Betaling mislukt',
  verlopen: 'Verlopen',
  geannuleerd: 'Geannuleerd',
  drukker_onzeker: 'Drukker onzeker',
  terugbetaald: 'Terugbetaald',
};

/** Statuses in which money has been received (and not refunded). Only these may ever reach the printer. */
export const PAID_STATUSES: readonly OrderStatus[] = [
  'betaald',
  'printbestand_klaar',
  'wacht_op_bevestiging',
  'bij_drukker_concept',
  'in_productie',
  'verzonden',
  'geleverd',
  'drukker_onzeker',
];

type Rule = { to: OrderStatus; by: readonly Actor[] };

const ADMIN_SYSTEM: readonly Actor[] = ['admin', 'system'];

const RULES: Record<OrderStatus, readonly Rule[]> = {
  concept: [
    { to: 'wacht_op_betaling', by: ['system', 'customer'] },
    { to: 'betaald', by: ['giftcard'] },
    { to: 'geannuleerd', by: ADMIN_SYSTEM },
  ],
  wacht_op_betaling: [
    { to: 'betaald', by: ['mollie'] },
    { to: 'betaling_mislukt', by: ['mollie'] },
    { to: 'verlopen', by: ['mollie'] },
    { to: 'geannuleerd', by: ['mollie', 'admin'] },
  ],
  betaling_mislukt: [
    { to: 'wacht_op_betaling', by: ['customer', 'system'] },
    { to: 'geannuleerd', by: ['admin'] },
  ],
  verlopen: [
    { to: 'wacht_op_betaling', by: ['customer', 'system'] },
    { to: 'geannuleerd', by: ['admin'] },
  ],
  betaald: [
    { to: 'printbestand_klaar', by: ADMIN_SYSTEM },
    { to: 'drukker_onzeker', by: ['system', 'print'] },
    { to: 'geannuleerd', by: ['admin'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  printbestand_klaar: [
    { to: 'wacht_op_bevestiging', by: ['print'] },
    { to: 'bij_drukker_concept', by: ['print'] },
    { to: 'drukker_onzeker', by: ['print', 'system'] },
    { to: 'geannuleerd', by: ['admin'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  wacht_op_bevestiging: [
    { to: 'in_productie', by: ['print'] },
    { to: 'printbestand_klaar', by: ['admin'] },
    { to: 'drukker_onzeker', by: ['print', 'system'] },
    { to: 'geannuleerd', by: ['admin'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  bij_drukker_concept: [
    { to: 'in_productie', by: ['print'] },
    { to: 'printbestand_klaar', by: ['admin', 'print'] },
    { to: 'drukker_onzeker', by: ['print', 'system'] },
    { to: 'geannuleerd', by: ['admin'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  in_productie: [
    { to: 'verzonden', by: ['print', 'admin'] },
    { to: 'drukker_onzeker', by: ['print', 'system'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  verzonden: [
    { to: 'geleverd', by: ['print', 'admin'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  geleverd: [{ to: 'terugbetaald', by: ['admin', 'mollie'] }],
  drukker_onzeker: [
    // Only a human decides what happened at the printer. Never an automatic retry.
    { to: 'printbestand_klaar', by: ['admin'] },
    { to: 'bij_drukker_concept', by: ['admin', 'print'] },
    { to: 'in_productie', by: ['admin', 'print'] },
    { to: 'verzonden', by: ['admin', 'print'] },
    { to: 'geannuleerd', by: ['admin'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  geannuleerd: [
    // Only when the customer stopped the payment, never after a cancellation in /beheer: see canPayAgain() in checkout.ts.
    { to: 'wacht_op_betaling', by: ['customer'] },
    { to: 'terugbetaald', by: ['admin', 'mollie'] },
  ],
  terugbetaald: [],
};

export function isOrderStatus(v: unknown): v is OrderStatus {
  return typeof v === 'string' && (ORDER_STATUSES as readonly string[]).includes(v);
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  return RULES[from].some((r) => r.to === to && r.by.includes(actor));
}

/** Targets an actor may choose from a given status (used to build the admin dropdown). */
export function allowedTargets(from: OrderStatus, actor: Actor): OrderStatus[] {
  return RULES[from].filter((r) => r.by.includes(actor)).map((r) => r.to);
}

export class TransitionError extends Error {
  constructor(
    public from: OrderStatus,
    public to: OrderStatus,
    public actor: Actor,
  ) {
    super(`Overgang ${from} → ${to} is niet toegestaan voor ${actor}`);
    this.name = 'TransitionError';
  }
}

export function assertTransition(from: OrderStatus, to: OrderStatus, actor: Actor): void {
  if (!canTransition(from, to, actor)) throw new TransitionError(from, to, actor);
}

export function isPaidStatus(s: OrderStatus): boolean {
  return PAID_STATUSES.includes(s);
}

import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  primaryKey,
} from 'drizzle-orm/pg-core';
import type { ContactSubject } from '@/lib/contact/subjects';
import type { DeliveryEstimate } from '@/lib/delivery';
import type { DiscountAppliesTo, DiscountKind } from '@/lib/discount';
import type { OrderStatus } from '@/lib/orders/status';
import type { PosterConfig } from '@/lib/poster/types';

// Docs: https://orm.drizzle.team/docs/sql-schema-declaration
// Column names in snake_case, TS names in camelCase. Amounts always in euro cents (integer).

export interface Address {
  firstName: string;
  lastName: string;
  street: string; // without number; orders from before phase 14 have the whole line here and an empty houseNumber
  houseNumber: string;
  /** Belgian box number or Dutch addition as typed by the customer ('' = none). Formatting: lib/orders/address.ts */
  addition: string;
  postalCode: string;
  city: string;
  country: 'BE' | 'NL';
}

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

// Every table has .enableRLS() and no policies: closed for Supabase's public API (anon key). The app connects as the
// owner of the tables and skips RLS. A new table needs .enableRLS() too; tests/unit/rls.test.ts checks this.
// Docs: https://supabase.com/docs/guides/database/postgres/row-level-security , https://orm.drizzle.team/docs/rls

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    number: text('number').notNull(),
    status: text('status').$type<OrderStatus>().notNull().default('concept'),
    /** Random secret so the customer can view the thank-you page and retry payment without login. */
    accessToken: text('access_token').notNull(),
    email: text('email').notNull(),
    /** Full name "Voornaam Achternaam", for searching and showing. The separate fields below are the source. */
    name: text('name').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phone: text('phone'),
    billingAddress: jsonb('billing_address').$type<Address>().notNull(),
    shippingAddress: jsonb('shipping_address').$type<Address>().notNull(),
    isGift: boolean('is_gift').notNull().default(false),
    giftMessage: text('gift_message'),
    giftWrap: boolean('gift_wrap').notNull().default(false),
    subtotalCents: integer('subtotal_cents').notNull(),
    shippingCents: integer('shipping_cents').notNull().default(0),
    /** Discount code of this order (phase 16). subtotal_cents stays the full price; total = subtotal + shipping - discount - gift card. */
    discountCode: text('discount_code'),
    discountCents: integer('discount_cents').notNull().default(0),
    /** Gift card used for this order (phase 18) and how much of it. total_cents is what is left for Mollie (0 = fully paid by the card). */
    giftCardCode: text('gift_card_code'),
    giftCardCents: integer('gift_card_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    printFileKey: text('print_file_key'),
    printFileCreatedAt: timestamp('print_file_created_at', { withTimezone: true }),
    trackingUrl: text('tracking_url'),
    /** Expected delivery at the moment of paying (phase 15); null when Gelato gave no period. */
    deliveryEstimate: jsonb('delivery_estimate').$type<DeliveryEstimate>(),
    /** When the `purchase` dataLayer event was handed to the browser (at most once per order, phase 9). */
    purchaseTrackedAt: timestamp('purchase_tracked_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('orders_number_idx').on(t.number), index('orders_status_idx').on(t.status), index('orders_created_idx').on(t.createdAt)],
).enableRLS();

export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  format: text('format').$type<'30x40' | '50x70'>().notNull(),
  paper: text('paper').$type<'mat' | 'zijdeglans'>().notNull(),
  frame: text('frame').$type<'geen' | 'zwart' | 'eiken' | 'wit'>().notNull(),
  posterConfig: jsonb('poster_config').$type<PosterConfig>().notNull(),
  quantity: integer('quantity').notNull().default(1),
  unitPriceCents: integer('unit_price_cents').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('mollie'),
    /** Mollie payment id (tr_...). In mock mode: tr_mock_... */
    molliePaymentId: text('mollie_payment_id').notNull(),
    status: text('status').notNull(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    checkoutUrl: text('checkout_url'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('payments_mollie_idx').on(t.molliePaymentId), index('payments_order_idx').on(t.orderId)],
).enableRLS();

export const printJobs = pgTable(
  'print_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    partner: text('partner').notNull().default('gelato'),
    /** quote | draft | confirm | status | cancel */
    action: text('action').notNull(),
    /** The provider mode at the time of the call: mock (dry-run), draft or live. */
    mode: text('mode').notNull(),
    externalId: text('external_id'),
    status: text('status').notNull(),
    trackingUrl: text('tracking_url'),
    /** Request body as sent (never contains the API key). */
    request: jsonb('request'),
    response: jsonb('response'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('print_jobs_order_idx').on(t.orderId), index('print_jobs_external_idx').on(t.externalId)],
).enableRLS();

export const emailLog = pgTable(
  'email_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    contactRequestId: uuid('contact_request_id').references(() => contactRequests.id, { onDelete: 'set null' }),
    giftCardId: uuid('gift_card_id').references(() => giftCards.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    /** wachtrij | verzonden | mock | fout */
    status: text('status').notNull(),
    providerId: text('provider_id'),
    /** One mail per (order, type) unless an admin explicitly resends. */
    idempotencyKey: text('idempotency_key').notNull(),
    error: text('error'),
    /** Rendered HTML + text, kept only in mock mode for the preview in /beheer. */
    previewHtml: text('preview_html'),
    previewText: text('preview_text'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('email_log_idem_idx').on(t.idempotencyKey), index('email_log_order_idx').on(t.orderId), index('email_log_gift_card_idx').on(t.giftCardId)],
).enableRLS();

export const orderEvents = pgTable(
  'order_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    /** status | betaling | mail | drukker | printbestand | notitie | actie */
    type: text('type').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    /** Who: "systeem", "mollie-webhook", "gelato-webhook", "beheer:<email>" */
    actor: text('actor').notNull(),
    reason: text('reason'),
    data: jsonb('data'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('order_events_order_idx').on(t.orderId, t.createdAt)],
).enableRLS();

export const contactRequests = pgTable('contact_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Full name "Voornaam Familienaam", for searching and showing. The separate fields below are the source (phase 19). */
  name: text('name').notNull(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  /** Race or club, only with the subject "samenwerking" ('' = none). */
  organisation: text('organisation').notNull(),
  email: text('email').notNull(),
  message: text('message').notNull().default(''),
  /** Phase 18. Requests from before that all came from the form for races and clubs: hence the default. */
  subject: text('subject').$type<ContactSubject>().notNull().default('samenwerking'),
  /** As typed by the visitor, not checked. */
  orderNumber: text('order_number'),
  handledAt: timestamp('handled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * Personal discount codes for testers (phase 16). The status is derived, see codeStatus() in lib/orders/discount.ts:
 * order_id = in use by that order, used_at = paid, disabled_at = switched off in /beheer.
 */
export const discountCodes = pgTable(
  'discount_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always in the form TAPER-XXXX-XXXX. */
    code: text('code').notNull(),
    /** First name of the tester: personal data, only for /beheer. */
    label: text('label').notNull(),
    /** Last day the code works (Belgian date). */
    expiresOn: date('expires_on').notNull(),
    /**
     * What the code does, see DiscountRule in lib/discount.ts. 'eindprijs' = the total becomes amount_cents, 'bedrag' = amount_cents off.
     * The defaults are the codes from before 23 December 2026: € 1 in total, only without a frame.
     */
    kind: text('kind').$type<DiscountKind>().notNull().default('eindprijs'),
    amountCents: integer('amount_cents').notNull().default(100),
    appliesTo: text('applies_to').$type<DiscountAppliesTo>().notNull().default('zonder_lijst'),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    usedAt: timestamp('used_at', { withTimezone: true }),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('discount_codes_code_idx').on(t.code),
    index('discount_codes_order_idx').on(t.orderId),
    check('discount_codes_kind_check', sql`${t.kind} in ('eindprijs', 'bedrag')`),
    check('discount_codes_amount_check', sql`${t.amountCents} between 100 and 20000`),
    check('discount_codes_applies_to_check', sql`${t.appliesTo} in ('zonder_lijst', 'met_lijst', 'beide')`),
  ],
).enableRLS();

/**
 * Gift cards (phase 18). A row is made when the buyer starts to pay; `code`, `expires_on` and the balance only come after
 * the payment (lib/gift-cards/purchase.ts). `balance_cents` is the balance now, and every change of it is written to
 * gift_card_moves in the same transaction, so balance = sum of the moves.
 */
export const giftCards = pgTable(
  'gift_cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Random secret so the buyer can see the status page and pay again without login. */
    accessToken: text('access_token').notNull(),
    amountCents: integer('amount_cents').notNull(),
    /** Full names "Voornaam Familienaam", for searching and showing. The separate fields are the source (phase 19). */
    buyerName: text('buyer_name').notNull(),
    buyerFirstName: text('buyer_first_name').notNull(),
    buyerLastName: text('buyer_last_name').notNull(),
    buyerEmail: text('buyer_email').notNull(),
    recipientName: text('recipient_name').notNull(),
    recipientFirstName: text('recipient_first_name').notNull(),
    recipientLastName: text('recipient_last_name').notNull(),
    message: text('message'),
    /** Who gets the mail with the card: koper | ontvanger. Only with ontvanger: recipient_email and send_on (Belgian date). */
    sendTo: text('send_to').$type<'koper' | 'ontvanger'>().notNull(),
    recipientEmail: text('recipient_email'),
    sendOn: date('send_on'),
    /** Validity in months as shown to the buyer, so a later change of the setting does not touch this card. */
    validMonths: integer('valid_months').notNull(),
    /** Latest Mollie payment. Paying again is only possible after the previous one ended, so one is enough. */
    molliePaymentId: text('mollie_payment_id'),
    paymentStatus: text('payment_status').notNull().default('open'),
    paymentAttempts: integer('payment_attempts').notNull().default(0),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    /** TAPER-BON-XXXX-XXXX; null = not paid. */
    code: text('code'),
    /** Last day the card works (Belgian date). */
    expiresOn: date('expires_on'),
    balanceCents: integer('balance_cents').notNull().default(0),
    /** When the mail with the card went out. */
    sentAt: timestamp('sent_at', { withTimezone: true }),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('gift_cards_code_idx').on(t.code),
    uniqueIndex('gift_cards_mollie_idx').on(t.molliePaymentId),
    index('gift_cards_created_idx').on(t.createdAt),
    // Last line of defence: whatever the code does, a card can never be used for more than its balance.
    check('gift_cards_balance_check', sql`${t.balanceCents} >= 0`),
  ],
).enableRLS();

/** Every change of a gift card balance. Rows are only added, never changed. */
export const giftCardMoves = pgTable(
  'gift_card_moves',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    giftCardId: uuid('gift_card_id')
      .notNull()
      .references(() => giftCards.id, { onDelete: 'restrict' }),
    type: text('type').$type<'aankoop' | 'gebruik' | 'vrijgave' | 'correctie'>().notNull(),
    /** Positive = balance up, negative = balance down. */
    amountCents: integer('amount_cents').notNull(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    actor: text('actor').notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('gift_card_moves_card_idx').on(t.giftCardId, t.createdAt), index('gift_card_moves_order_idx').on(t.orderId)],
).enableRLS();

/** Atomic yearly counter for order numbers TP-2026-00001. */
export const orderCounters = pgTable('order_counters', {
  year: integer('year').primaryKey(),
  last: integer('last').notNull().default(0),
}).enableRLS();

/** Rate limiting (e.g. AI story requests per visitor per hour). Key is a salted hash, never a raw IP. */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
).enableRLS();

/** Cookieless, aggregated page views: only a day, a path and a count. No IP, no user agent, no id. */
export const pageViews = pgTable(
  'page_views',
  {
    day: date('day').notNull(),
    path: text('path').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.path] })],
).enableRLS();

/**
 * What an admin may change in /beheer/instellingen (phase 9): order stop, site notice and (phase 18) the limits of the
 * gift card. Never prices, *_MODE switches, keys or anything that puts scripts on the site.
 */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text('updated_by').notNull(),
}).enableRLS();

/** Audit trail: every change of a setting (who, which, old, new, when). */
export const settingsEvents = pgTable(
  'settings_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actor: text('actor').notNull(),
    setting: text('setting').notNull(),
    oldValue: jsonb('old_value'),
    newValue: jsonb('new_value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('settings_events_created_idx').on(t.createdAt)],
).enableRLS();

/** Mock-only: state of fake Mollie payments, so the mock behaves like an external service. */
export const mockPayments = pgTable('mock_payments', {
  id: text('id').primaryKey(),
  status: text('status').notNull(),
  amountValue: text('amount_value').notNull(),
  amountCurrency: text('amount_currency').notNull(),
  description: text('description').notNull(),
  redirectUrl: text('redirect_url').notNull(),
  webhookUrl: text('webhook_url'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true })
    .notNull()
    .default(sql`now() + interval '15 minutes'`),
}).enableRLS();

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type PrintJob = typeof printJobs.$inferSelect;
export type EmailLogRow = typeof emailLog.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type ContactRequest = typeof contactRequests.$inferSelect;
export type DiscountCode = typeof discountCodes.$inferSelect;
export type GiftCard = typeof giftCards.$inferSelect;
export type GiftCardMove = typeof giftCardMoves.$inferSelect;
export type SettingsEvent = typeof settingsEvents.$inferSelect;

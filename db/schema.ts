import { sql } from 'drizzle-orm';
import {
  boolean,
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
import type { OrderStatus } from '@/lib/orders/status';
import type { PosterConfig } from '@/lib/poster/types';

// Docs: https://orm.drizzle.team/docs/sql-schema-declaration
// Column names in snake_case, TS names in camelCase. Amounts always in euro cents (integer).

export interface Address {
  name: string;
  street: string; // street + number
  postalCode: string;
  city: string;
  country: 'BE' | 'NL';
}

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    number: text('number').notNull(),
    status: text('status').$type<OrderStatus>().notNull().default('concept'),
    /** Random secret so the customer can view the thank-you page and retry payment without login. */
    accessToken: text('access_token').notNull(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    billingAddress: jsonb('billing_address').$type<Address>().notNull(),
    shippingAddress: jsonb('shipping_address').$type<Address>().notNull(),
    isGift: boolean('is_gift').notNull().default(false),
    giftMessage: text('gift_message'),
    giftWrap: boolean('gift_wrap').notNull().default(false),
    subtotalCents: integer('subtotal_cents').notNull(),
    shippingCents: integer('shipping_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    printFileKey: text('print_file_key'),
    printFileCreatedAt: timestamp('print_file_created_at', { withTimezone: true }),
    trackingUrl: text('tracking_url'),
    /** When the `purchase` dataLayer event was handed to the browser (at most once per order, phase 9). */
    purchaseTrackedAt: timestamp('purchase_tracked_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('orders_number_idx').on(t.number), index('orders_status_idx').on(t.status), index('orders_created_idx').on(t.createdAt)],
);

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
});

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
);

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
);

export const emailLog = pgTable(
  'email_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    waitlistId: uuid('waitlist_id').references(() => waitlist.id, { onDelete: 'set null' }),
    contactRequestId: uuid('contact_request_id').references(() => contactRequests.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    /** wachtrij | verzonden | mock | fout */
    status: text('status').notNull(),
    providerId: text('provider_id'),
    /** One mail per (order|waitlist, type) unless an admin explicitly resends. */
    idempotencyKey: text('idempotency_key').notNull(),
    error: text('error'),
    /** Rendered HTML + text, kept only in mock mode for the preview in /beheer. */
    previewHtml: text('preview_html'),
    previewText: text('preview_text'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('email_log_idem_idx').on(t.idempotencyKey), index('email_log_order_idx').on(t.orderId)],
);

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
);

export const waitlist = pgTable(
  'waitlist',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    source: text('source').notNull(),
    consentText: text('consent_text').notNull(),
    confirmToken: text('confirm_token').notNull(),
    unsubscribeToken: text('unsubscribe_token').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('waitlist_email_idx').on(t.email),
    uniqueIndex('waitlist_confirm_idx').on(t.confirmToken),
    uniqueIndex('waitlist_unsub_idx').on(t.unsubscribeToken),
  ],
);

export const contactRequests = pgTable('contact_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  organisation: text('organisation').notNull(),
  email: text('email').notNull(),
  message: text('message').notNull().default(''),
  handledAt: timestamp('handled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Atomic yearly counter for order numbers TP-2026-00001. */
export const orderCounters = pgTable('order_counters', {
  year: integer('year').primaryKey(),
  last: integer('last').notNull().default(0),
});

/** Rate limiting (e.g. AI story requests per visitor per hour). Key is a salted hash, never a raw IP. */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

/** Cookieless, aggregated page views: only a day, a path and a count. No IP, no user agent, no id. */
export const pageViews = pgTable(
  'page_views',
  {
    day: date('day').notNull(),
    path: text('path').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.path] })],
);

/**
 * Operational switches that an admin may change in /beheer/instellingen (phase 9): order stop and site notice.
 * Never amounts, *_MODE switches, keys or anything that puts scripts on the site.
 */
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text('updated_by').notNull(),
});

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
);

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
});

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type PrintJob = typeof printJobs.$inferSelect;
export type EmailLogRow = typeof emailLog.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type WaitlistRow = typeof waitlist.$inferSelect;
export type ContactRequest = typeof contactRequests.$inferSelect;
export type SettingsEvent = typeof settingsEvents.$inferSelect;

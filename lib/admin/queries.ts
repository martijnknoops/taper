import { and, asc, desc, eq, gte, ilike, lt, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { contactRequests, discountCodes, emailLog, orderEvents, orderItems, orders, payments, printJobs } from '@/db/schema';
import { isOrderStatus, type OrderStatus } from '@/lib/orders/status';

export interface OrderFilter {
  q?: string;
  status?: string;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD (inclusive)
}

function orderWhere(f: OrderFilter): SQL | undefined {
  const parts: SQL[] = [];
  if (f.q?.trim()) {
    const q = `%${f.q.trim().replace(/[%_\\]/g, (c) => '\\' + c)}%`;
    parts.push(or(ilike(orders.number, q), ilike(orders.email, q), ilike(orders.name, q))!);
  }
  if (f.status && isOrderStatus(f.status)) parts.push(eq(orders.status, f.status));
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) parts.push(gte(orders.createdAt, new Date(`${f.from}T00:00:00`)));
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) {
    const end = new Date(`${f.to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    parts.push(lt(orders.createdAt, end));
  }
  return parts.length ? and(...parts) : undefined;
}

export async function listOrders(f: OrderFilter, limit = 500) {
  const db = await getDb();
  const rows = await db
    .select({ order: orders, tester: discountCodes.label })
    .from(orders)
    .leftJoin(discountCodes, eq(discountCodes.code, orders.discountCode))
    .where(orderWhere(f))
    .orderBy(desc(orders.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r.order, tester: r.tester }));
}

export async function statusCounts(): Promise<Partial<Record<OrderStatus, number>>> {
  const db = await getDb();
  const rows = await db.select({ status: orders.status, n: sql<number>`count(*)::int` }).from(orders).groupBy(orders.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

export async function orderDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) return null;
  const [items, pays, jobs, events, mails, codes] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)),
    db.select().from(payments).where(eq(payments.orderId, id)).orderBy(asc(payments.createdAt)),
    db.select().from(printJobs).where(eq(printJobs.orderId, id)).orderBy(asc(printJobs.createdAt)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.createdAt)),
    db
      .select({ id: emailLog.id, type: emailLog.type, recipient: emailLog.recipient, subject: emailLog.subject, status: emailLog.status, createdAt: emailLog.createdAt, error: emailLog.error })
      .from(emailLog)
      .where(eq(emailLog.orderId, id))
      .orderBy(asc(emailLog.createdAt)),
    order.discountCode ? db.select({ label: discountCodes.label }).from(discountCodes).where(eq(discountCodes.code, order.discountCode)) : [],
  ]);
  return { order, items, payments: pays, printJobs: jobs, events, mails, tester: codes[0]?.label ?? null };
}

export async function listEmails(type?: string, limit = 300) {
  const db = await getDb();
  return db
    .select({ id: emailLog.id, type: emailLog.type, recipient: emailLog.recipient, subject: emailLog.subject, status: emailLog.status, createdAt: emailLog.createdAt, orderId: emailLog.orderId, giftCardId: emailLog.giftCardId, hasPreview: sql<boolean>`${emailLog.previewHtml} is not null` })
    .from(emailLog)
    .where(type ? eq(emailLog.type, type) : undefined)
    .orderBy(desc(emailLog.createdAt))
    .limit(limit);
}

export async function getEmail(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const db = await getDb();
  const [row] = await db.select().from(emailLog).where(eq(emailLog.id, id));
  return row ?? null;
}

export async function listContacts() {
  const db = await getDb();
  return db.select().from(contactRequests).orderBy(desc(contactRequests.createdAt));
}

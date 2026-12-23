import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orderEvents } from '@/db/schema';
import { changeStatus, formatOrderNumber, nextOrderNumber } from '@/lib/orders/service';
import { ORDER_STATUSES, TransitionError } from '@/lib/orders/status';
import { seed } from '@/scripts/seed';
import { createTestOrder } from './helpers';

describe('bestellingen in de database', () => {
  beforeAll(async () => {
    await getDb();
  });

  it('bestelnummers lopen op per jaar', async () => {
    const db = await getDb();
    const a = await nextOrderNumber(db, new Date('2030-03-01T10:00:00Z'));
    const b = await nextOrderNumber(db, new Date('2030-06-01T10:00:00Z'));
    const c = await nextOrderNumber(db, new Date('2031-01-01T10:00:00Z'));
    expect([a, b, c]).toEqual(['TP-2030-00001', 'TP-2030-00002', 'TP-2031-00001']);
    expect(formatOrderNumber(2026, 1)).toBe('TP-2026-00001');
  });

  it('jaargrens volgt de Belgische tijd', async () => {
    const db = await getDb();
    // 31 dec 23:30 UTC = 1 jan 00:30 in Brussel
    expect(await nextOrderNumber(db, new Date('2032-12-31T23:30:00Z'))).toBe('TP-2033-00001');
  });

  it('statuswijziging schrijft een gebeurtenis en is idempotent', async () => {
    const order = await createTestOrder();
    const r1 = await changeStatus(order.id, 'wacht_op_betaling', 'customer');
    const r2 = await changeStatus(order.id, 'wacht_op_betaling', 'customer');
    expect(r1.changed).toBe(true);
    expect(r2.changed).toBe(false);
    const db = await getDb();
    const ev = await db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id));
    expect(ev).toHaveLength(1);
  });

  it('weigert verboden overgangen', async () => {
    const order = await createTestOrder();
    await expect(changeStatus(order.id, 'betaald', 'admin')).rejects.toBeInstanceOf(TransitionError);
  });

  it('de seed maakt één bestelling per status', async () => {
    expect(await seed()).toBe(ORDER_STATUSES.length);
  });
});

import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Mode, ProviderName } from "@/core/constants";
import { AppError } from "@/server/contracts";
import { db } from "@/server/db/client";
import type { ChargeRefund } from "@/server/payments/stripe";
import { orderEvents, orders, recipients, type NewOrderRow, type NewRecipientRow, type OrderRow, type RecipientRow } from "@/server/db/schema";

export type OrderRecord = OrderRow & { recipients: RecipientRow[] };
export type OrderOperation = {
  order: OrderRecord;
  update(patch: Partial<OrderRow>): Promise<void>;
  updateRecipient(index: number, patch: Partial<RecipientRow>): Promise<void>;
  renew(): Promise<void>;
  event(type: string, data?: Record<string, unknown>): Promise<void>;
};

const leaseUntil = sql<Date>`now() + interval '120 seconds'`;

export function missingOrder() {
  return new AppError("order_not_found", "Order reference not found.", { status: 404 });
}

function operationBusy() {
  return new AppError("idempotency_conflict", "Another operation is in progress for this order.", { status: 409, retryable: true });
}

export async function insertOrder(order: NewOrderRow & { id: string }, items: NewRecipientRow[]) {
  await db.batch([db.insert(orders).values(order), db.insert(recipients).values(items)]);
}

export async function readOrder(ref: string): Promise<OrderRecord | null> {
  if (!/^scp_(test|live)_[a-f0-9]{32}$/.test(ref)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.ref, ref));
  if (!order) return null;
  const items = await db.select().from(recipients).where(eq(recipients.orderId, order.id)).orderBy(asc(recipients.index));
  return { ...order, recipients: items };
}

// A refund webhook must be able to record the Stripe fact while another request owns the order lease.
export async function storeChargeRefund(ref: string, mode: Mode, intent: string, observed: ChargeRefund) {
  const match = and(eq(orders.ref, ref), eq(orders.mode, mode),
    or(isNull(orders.stripePaymentIntentId), eq(orders.stripePaymentIntentId, intent)));
  const fields = { intent: orders.stripePaymentIntentId, refunds: orders.stripeChargeRefunds };
  if (!observed.full && !observed.amount) {
    const [row] = await db.select(fields).from(orders).where(match);
    return row;
  }
  const [row] = await db.update(orders).set({
    stripeChargeRefunds: sql`${orders.stripeChargeRefunds} || jsonb_build_object(${intent}::text, jsonb_build_object(
      'amount', greatest(coalesce((${orders.stripeChargeRefunds} -> ${intent}::text ->> 'amount')::integer, 0), ${observed.amount}::integer),
      'full', coalesce((${orders.stripeChargeRefunds} -> ${intent}::text ->> 'full')::boolean, false) or ${observed.full}::boolean
    ))`,
  }).where(match).returning(fields);
  return row;
}

export async function findDraftRef(mode: Mode, key: string, since: Date) {
  const [row] = await db.select({ ref: orders.ref, payloadHash: orders.payloadHash }).from(orders).where(and(
    eq(orders.mode, mode), eq(orders.idempotencyKey, key), gte(orders.createdAt, since),
  )).orderBy(desc(orders.createdAt)).limit(1);
  return row;
}

export async function findPreview(id: string, now: Date) {
  if (!/^[a-f0-9]{32}\.png$/.test(id)) return null;
  const keys = [`test/preview/${id}`, `live/preview/${id}`];
  const [front, back] = await Promise.all([
    db.select({ key: orders.frontPreviewKey }).from(orders)
      .where(and(inArray(orders.frontPreviewKey, keys), gt(orders.expiresAt, now))).limit(1),
    db.select({ key: recipients.backPreviewKey }).from(recipients)
      .innerJoin(orders, eq(recipients.orderId, orders.id))
      .where(and(inArray(recipients.backPreviewKey, keys), gt(orders.expiresAt, now),
        eq(orders.status, "awaiting_payment"), isNull(orders.paidAt))).limit(1),
  ]);
  return front[0] ?? back[0] ?? null;
}

export async function findProviderRecipient(provider: ProviderName, providerOrderId: string, mode?: Mode) {
  const rows = await db.select({ ref: orders.ref, index: recipients.index }).from(recipients)
    .innerJoin(orders, eq(recipients.orderId, orders.id)).where(and(
      eq(recipients.provider, provider), eq(recipients.providerOrderId, providerOrderId), mode ? eq(orders.mode, mode) : undefined,
    )).limit(2);
  return rows.length === 1 ? rows[0] : null;
}

export async function withOrderOperation<T>(ref: string, run: (operation: OrderOperation) => Promise<T>): Promise<T> {
  const operationId = randomUUID();
  const [claim] = await db.update(orders).set({ operationId, operationUntil: leaseUntil }).where(and(
    eq(orders.ref, ref), or(isNull(orders.operationUntil), lt(orders.operationUntil, sql`now()`)),
  )).returning({ id: orders.id });
  if (!claim) {
    if (!await readOrder(ref)) throw missingOrder();
    throw operationBusy();
  }
  const identity = and(eq(orders.id, claim.id), eq(orders.operationId, operationId));
  try {
    const snapshot = await readOrder(ref);
    if (!snapshot || snapshot.operationId !== operationId) throw operationBusy();
    const order = snapshot;
    async function update(patch: Partial<OrderRow>) {
      const [row] = await db.update(orders).set({ ...patch, updatedAt: new Date() }).where(identity).returning();
      if (!row) throw operationBusy();
      Object.assign(order, row);
    }
    async function renew() {
      const [row] = await db.update(orders).set({ operationUntil: leaseUntil }).where(identity).returning({ id: orders.id });
      if (!row) throw operationBusy();
    }
    async function updateRecipient(index: number, patch: Partial<RecipientRow>) {
      const [row] = await db.update(recipients).set({ ...patch, updatedAt: new Date() }).where(and(
        eq(recipients.orderId, claim.id), eq(recipients.index, index),
        sql`exists (select 1 from ${orders} where ${identity} for update)`,
      )).returning();
      if (!row) throw operationBusy();
      const item = order.recipients.find((recipient) => recipient.index === index);
      if (item) Object.assign(item, row);
    }
    function event(type: string, data?: Record<string, unknown>) {
      return db.insert(orderEvents).values({ orderId: claim.id, type, data }).then(() => undefined);
    }
    return await run({ order, update, updateRecipient, renew, event });
  } finally {
    await db.update(orders).set({ operationId: null, operationUntil: null }).where(identity);
  }
}

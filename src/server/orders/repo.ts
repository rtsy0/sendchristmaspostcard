import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Mode, ProviderName } from "@/core/constants";
import { isTerminalOrderStatus } from "@/core/order-state";
import { missingOrder } from "@/core/input-errors";
import { AppError } from "@/server/contracts";
import { externalTimeout, remainingTime } from "@/server/http/deadline";
import { db } from "@/server/db/client";
import type { ChargeRefund } from "@/server/payments/stripe";
import { orderEvents, orders, recipients, type NewOrderRow, type NewRecipientRow, type OrderRow, type OrderSweepClass, type RecipientRow } from "@/server/db/schema";
import { CHECKOUT_SESSION_ID } from "./checkout-link";

export type OrderRecord = OrderRow & { recipients: RecipientRow[] };
export type OrderOperation = {
  order: OrderRecord;
  update(patch: Partial<OrderRow>): Promise<void>;
  updateRecipient(index: number, patch: Partial<RecipientRow>): Promise<void>;
  markDispatch(index: number, provider: NonNullable<RecipientRow["provider"]>, at: Date, intent: string, refund: ChargeRefund): Promise<boolean>;
  renew(): Promise<void>;
  markSweep(work: OrderSweepClass, at: Date): Promise<void>;
  event(type: string, data?: Record<string, unknown>): Promise<void>;
};

const leaseUntil = sql<Date>`now() + interval '120 seconds'`;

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

export async function findCheckoutOrder(sessionId: string) {
  if (!CHECKOUT_SESSION_ID.test(sessionId)) return null;
  const [order] = await db.select({
    id: orders.id, ref: orders.ref, mode: orders.mode, status: orders.status, paidAt: orders.paidAt, expiresAt: orders.expiresAt,
    frontPreviewKey: orders.frontPreviewKey, stripeCheckoutSessionId: orders.stripeCheckoutSessionId,
    checkoutReconciledAt: orders.checkoutReconciledAt, stripePaymentIntentId: orders.stripePaymentIntentId,
  }).from(orders).where(eq(orders.stripeCheckoutSessionId, sessionId));
  if (!order) return null;
  // Only routing fields: the return page never sees names, addresses or messages.
  const items = await db.select({ country: recipients.country, provider: recipients.provider })
    .from(recipients).where(eq(recipients.orderId, order.id));
  return { ...order, recipients: items };
}

export async function findCheckoutLink(sessionId: string) {
  if (!CHECKOUT_SESSION_ID.test(sessionId)) return null;
  const [order] = await db.select({
    mode: orders.mode, status: orders.status, paidAt: orders.paidAt, expiresAt: orders.expiresAt,
    stripeCheckoutUrl: orders.stripeCheckoutUrl, stripeCheckoutExpiresAt: orders.stripeCheckoutExpiresAt,
  }).from(orders).where(eq(orders.stripeCheckoutSessionId, sessionId));
  return order ?? null;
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

/**
 * Backoff (ms) while another operation holds the order lease. A status read schedules a short background Checkout
 * reconcile (one Stripe lookup); a customer action right after it should wait that out instead of failing with 409.
 */
export const BUSY_ORDER_RETRY_DELAYS_MS = [50, 100, 200, 400, 800, 1600] as const;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withOrderOperation<T>(
  ref: string,
  run: (operation: OrderOperation) => Promise<T>,
  { waitIfBusy = false }: { waitIfBusy?: boolean } = {},
): Promise<T> {
  const operationId = randomUUID();
  async function tryClaim() {
    const [row] = await db.update(orders).set({ operationId, operationUntil: leaseUntil }).where(and(
      eq(orders.ref, ref), or(isNull(orders.operationUntil), lt(orders.operationUntil, sql`now()`)),
    )).returning({ id: orders.id });
    return row;
  }
  let claim = await tryClaim();
  if (!claim && !await readOrder(ref)) throw missingOrder();
  // Only the claim is retried: nothing has run yet, so waiting cannot repeat a side effect.
  for (const delay of waitIfBusy ? BUSY_ORDER_RETRY_DELAYS_MS : []) {
    if (claim) break;
    const remaining = remainingTime();
    if (remaining !== undefined && remaining <= delay) break;
    await pause(delay);
    claim = await tryClaim();
  }
  if (!claim) throw operationBusy();
  const identity = and(eq(orders.id, claim.id), eq(orders.operationId, operationId));
  try {
    const snapshot = await readOrder(ref);
    if (!snapshot || snapshot.operationId !== operationId) throw operationBusy();
    const order = snapshot;
    async function update(patch: Partial<OrderRow>) {
      const updatedAt = new Date();
      const status = patch.status && patch.status !== order.status ? patch.status : null;
      const terminalAt = status ? (isTerminalOrderStatus(status) ? updatedAt : null) : order.terminalAt;
      const [row] = await db.update(orders).set({ ...patch, updatedAt, terminalAt }).where(identity).returning();
      if (!row) throw operationBusy();
      Object.assign(order, row);
    }
    async function renew() {
      const [row] = await db.update(orders).set({ operationUntil: leaseUntil }).where(identity).returning({ id: orders.id });
      if (!row) throw operationBusy();
      externalTimeout(Infinity);
    }
    async function markSweep(work: OrderSweepClass, at: Date) {
      await db.update(orders).set({
        sweepCheckedAt: sql`${orders.sweepCheckedAt} || jsonb_build_object(${work}::text, ${at.toISOString()}::text)`,
      }).where(identity);
    }
    async function patchRecipient(index: number, patch: Partial<RecipientRow>, orderCondition = identity) {
      const [row] = await db.update(recipients).set({ ...patch, updatedAt: new Date() }).where(and(
        eq(recipients.orderId, claim.id), eq(recipients.index, index),
        sql`exists (select 1 from ${orders} where ${orderCondition} for update)`,
      )).returning();
      if (!row) return false;
      const item = order.recipients.find((recipient) => recipient.index === index);
      if (item) Object.assign(item, row);
      return true;
    }
    async function updateRecipient(index: number, patch: Partial<RecipientRow>) {
      if (!await patchRecipient(index, patch)) throw operationBusy();
    }
    function markDispatch(index: number, provider: NonNullable<RecipientRow["provider"]>, at: Date, intent: string, refund: ChargeRefund) {
      // The order-row lock serializes the marker with refund webhook writes, even when they bypass the lease.
      const current = sql`${orders.stripeChargeRefunds} -> ${intent}::text`;
      const safe = and(identity, eq(orders.stripePaymentIntentId, intent),
        sql`${orders.stripeRefundRequestedIntentId} is distinct from ${intent}`,
        sql`coalesce((${current} ->> 'amount')::integer, 0) = ${refund.amount}`,
        sql`coalesce((${current} ->> 'full')::boolean, false) = ${refund.full}`,
        sql`not exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
          and ${recipients.refundRequestedAt} is not null and ${recipients.refundedAt} is null)`);
      return patchRecipient(index, { provider, submitDispatchedAt: at }, safe);
    }
    function event(type: string, data?: Record<string, unknown>) {
      return db.insert(orderEvents).values({ orderId: claim.id, type, data }).then(() => undefined);
    }
    return await run({ order, update, updateRecipient, markDispatch, renew, markSweep, event });
  } finally {
    await db.update(orders).set({ operationId: null, operationUntil: null }).where(identity);
  }
}

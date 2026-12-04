import { and, asc, eq, inArray, isNotNull, isNull, lte, not, or, sql } from "drizzle-orm";
import { LIMITS, type RecipientStatus } from "@/core/constants";
import { nextPrintRun } from "@/core/cutoffs";
import { TERMINAL_ORDER_STATUSES, isTerminalOrderStatus, transition } from "@/core/order-state";
import { AppError, type BlobStore } from "@/server/contracts";
import { db } from "@/server/db/client";
import { orders, recipients, uploads, type OrderSweepClass } from "@/server/db/schema";
import { DeadlineExceeded, externalTimeout, remainingTime, withinBudget } from "@/server/http/deadline";
import type { CheckoutState, OrderPayments } from "@/server/payments/stripe";
import { purgeIdempotencyKeys } from "@/server/security/idempotency";
import { acceptsTrackingStatus, advanceOrderStatus, dispatchAllowed, SAFE_RETRY_MS, type createFulfilmentWorker } from "./fulfil";
import { withOrderOperation, type OrderOperation } from "./repo";

export const CHECKOUT_RECONCILE_INTERVAL_MS = 30_000;
const DAY_MS = 24 * 60 * 60 * 1000;

async function redact(op: OrderOperation, now: Date, storage: BlobStore) {
  const { order } = op;
  if (order.piiPurgedAt) return;
  const keys = [order.frontPreviewKey, order.frontPrintKey, order.photoKey, ...Object.values(order.profileFrontKeys),
    ...order.recipients.flatMap(({ backPreviewKey, backPrintKey }) => [backPreviewKey, backPrintKey])];
  await op.renew();
  await storage.deletePrivate([...new Set(keys.filter((key): key is string => Boolean(key)))]);
  for (const { index, country } of order.recipients) {
    await op.updateRecipient(index, {
      address: { country, name: "", line1: "", city: "", postalCode: "" }, message: "", backPreviewKey: null, backPrintKey: null,
    });
  }
  await op.update({
    card: { ...order.card, message: "", from: undefined, front: order.card.front.type === "photo"
      ? { type: "design", designId: "gilded-greeting" } : order.card.front },
    buyerEmail: null, frontPreviewKey: null, frontPrintKey: null, photoKey: null, profileFrontKeys: {}, ipHash: null,
    stripeCheckoutUrl: null, piiPurgedAt: now,
  });
}

const batches = {
  reconcile: { limit: 25, budget: 35_000 },
  dispatch: { limit: 25, budget: 45_000 },
  refund: { limit: 25, budget: 45_000 },
  tracking: { limit: 50, budget: 40_000 },
  redaction: { limit: 50, budget: 40_000 },
  uploads: { limit: 50, budget: 40_000 },
};

/**
 * print.one has no webhooks on our plan, so the tracking sweep is how its items progress. Its API allows
 * 150 requests per 10 minutes per endpoint and the sweep runs every 10 minutes: cap item polls per run.
 */
export const PRINTONE_POLLS_PER_SWEEP = 60;

const pendingRefund = and(isNotNull(recipients.refundRequestedAt), isNull(recipients.refundedAt));
const refundWork = or(isNotNull(orders.stripeRefundRequestedIntentId),
  sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
    and (${recipients.cancelRequestedAt} is not null or (${pendingRefund})))`)!;

function leastRecentlyChecked(work: OrderSweepClass) {
  return asc(sql`coalesce((${orders.sweepCheckedAt} ->> ${work}::text)::timestamptz, ${orders.createdAt})`);
}

export async function runOrderSweep(now: Date, { storage, payments, worker, reconcileCheckout, resumeWholeRefund }: {
  storage: BlobStore;
  payments: OrderPayments;
  worker: ReturnType<typeof createFulfilmentWorker>;
  reconcileCheckout: (op: OrderOperation, at: Date, settleOnly: boolean) => Promise<CheckoutState | null>;
  resumeWholeRefund: (op: OrderOperation) => Promise<void>;
}) {
  const paidBefore = new Date(now.getTime() - 10 * 60 * 1000);
  const retryBefore = new Date(now.getTime() - SAFE_RETRY_MS);
  const retentionBefore = new Date(now.getTime() - LIMITS.piiRetentionDaysAfterFulfilment * DAY_MS);
  const checkoutDue = or(isNull(orders.checkoutReconciledAt),
    lte(orders.checkoutReconciledAt, new Date(now.getTime() - CHECKOUT_RECONCILE_INTERVAL_MS)));
  const liveShutdown = dispatchAllowed("live") ? undefined : and(eq(orders.mode, "live"), isNotNull(orders.stripeCheckoutUrl));
  const results = { processed: 0, failed: 0, uploadsDeleted: 0 };
  const counted = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  function recordError(error: unknown) {
    if (error instanceof DeadlineExceeded || (error instanceof AppError && error.code === "idempotency_conflict")) return;
    results.failed++;
    console.warn("Order sweep step failed", { code: error instanceof Error ? error.name : "unknown" });
  }

  async function visit(ref: string, run: (op: OrderOperation) => Promise<void>) {
    const work = (async () => {
      try {
        await withOrderOperation(ref, run);
        if (!counted.has(ref)) results.processed++;
        counted.add(ref);
      } catch (error) {
        recordError(error);
      }
    })();
    inFlight.set(ref, work);
    try { await work; }
    finally { inFlight.delete(ref); }
  }

  async function processOrders(rows: readonly { ref: string }[], run: (op: OrderOperation) => Promise<void>) {
    const deferred: string[] = [];
    for (const { ref } of rows) {
      if (remainingTime() === 0) return;
      if (inFlight.has(ref)) deferred.push(ref);
      else await visit(ref, run);
    }
    // A card can need tracking while another card on the same order is being processed.
    for (const ref of deferred) {
      while (inFlight.has(ref) && remainingTime() !== 0) await inFlight.get(ref);
      if (remainingTime() === 0) return;
      await visit(ref, run);
    }
  }

  const newlyPaid: { ref: string }[] = [];
  const newRefunds: { ref: string }[] = [];
  const newlyExpired: { ref: string }[] = [];
  const reconcile = withinBudget(batches.reconcile.budget, async () => {
    const rows = await db.select({ ref: orders.ref }).from(orders).where(and(eq(orders.status, "awaiting_payment"),
      isNull(orders.stripeRefundRequestedIntentId), or(
        and(isNull(orders.stripeCheckoutSessionId), lte(orders.expiresAt, now)),
        and(isNotNull(orders.stripeCheckoutSessionId), or(and(lte(orders.createdAt, paidBefore), checkoutDue), liveShutdown)),
      ),
    )).orderBy(asc(sql`coalesce(${orders.checkoutReconciledAt}, ${orders.createdAt})`)).limit(batches.reconcile.limit);
    await processOrders(rows, async (op) => {
      const { order } = op;
      if (order.status !== "awaiting_payment" || order.stripeRefundRequestedIntentId) return;
      const session = await reconcileCheckout(op, now, true);
      const { status, stripeRefundRequestedIntentId } = op.order;
      if (status === "refunded") return;
      if (stripeRefundRequestedIntentId) newRefunds.push(order);
      if (status === "paid") newlyPaid.push(order);
      if (status !== "awaiting_payment" || stripeRefundRequestedIntentId) return;

      const shutdown = !dispatchAllowed(order.mode) && Boolean(order.stripeCheckoutUrl);
      const shouldExpireSession = session?.status === "open" || (!session && shutdown);
      if (order.stripeCheckoutSessionId && shouldExpireSession && (shutdown || order.expiresAt <= now)) {
        await op.renew();
        await payments.expireCheckout(order.mode, order.stripeCheckoutSessionId);
        await op.update({ stripeCheckoutUrl: null, stripeCheckoutExpiresAt: now });
      }
      if (order.expiresAt > now || (order.stripeCheckoutSessionId && !shouldExpireSession && session?.status !== "expired")) return;
      await op.update({ status: transition(order.status, "expire") });
      for (const item of order.recipients) await op.updateRecipient(item.index, { status: "cancelled" });
      newlyExpired.push(order);
    });

    // A machine payment whose result was lost can still succeed after the order was paid through Checkout, cancelled
    // or expired. Looking it up records a refund for it. Awaiting orders are looked up above and on their next payment.
    const unconfirmed = await db.select({ ref: orders.ref }).from(orders)
      .where(and(isNotNull(orders.mppAttemptedAt), not(eq(orders.status, "awaiting_payment"))))
      .orderBy(asc(orders.mppAttemptedAt)).limit(batches.reconcile.limit);
    await processOrders(unconfirmed, async (op) => {
      const { order } = op;
      if (!order.mppAttemptedAt || order.status === "awaiting_payment") return;
      const pending = order.stripeRefundRequestedIntentId;
      await reconcileCheckout(op, now, true);
      if (op.order.stripeRefundRequestedIntentId && !pending) newRefunds.push(order);
    });
  }).catch(recordError);

  async function processWithReconciledRows(rows: { ref: string }[], fresh: { ref: string }[], limit: number, run: (op: OrderOperation) => Promise<void>) {
    await processOrders(rows, run);
    if (rows.length >= limit || remainingTime() === 0) return;
    await reconcile;
    const visited = new Set(rows.map(({ ref }) => ref));
    await processOrders(fresh.filter(({ ref }) => !visited.has(ref)).slice(0, limit - rows.length), run);
  }

  const dispatch = withinBudget(batches.dispatch.budget, async () => {
    const dispatchedAt = sql`coalesce(${recipients.submitDispatchedAt},
      case when ${recipients.submitAttempts} = 0 then ${recipients.submitStartedAt} end)`;
    const modeEnabled = dispatchAllowed("live") ? undefined : eq(orders.mode, "test");
    const rows = await db.select({ ref: orders.ref }).from(orders).where(and(inArray(orders.status, ["paid", "failed"]),
      isNotNull(orders.stripePaymentIntentId), isNull(orders.piiPurgedAt), not(refundWork),
      sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
        and ${recipients.providerOrderId} is null and ${recipients.status} in ('pending', 'failed')
        and (${or(lte(dispatchedAt, retryBefore), and(isNull(dispatchedAt), modeEnabled,
          or(isNull(recipients.submitRetryAt), lte(recipients.submitRetryAt, now))))}))`,
    )).orderBy(leastRecentlyChecked("dispatch"), asc(orders.id)).limit(batches.dispatch.limit);
    await processWithReconciledRows(rows, newlyPaid, batches.dispatch.limit, async (op) => {
      await op.markSweep("dispatch", now);
      await worker.submitPaid(op, now);
    });
  }).catch(recordError);

  const refund = withinBudget(batches.refund.budget, async () => {
    const rows = await db.select({ ref: orders.ref }).from(orders).where(and(not(eq(orders.status, "refunded")), refundWork))
      .orderBy(leastRecentlyChecked("refund"), asc(orders.id)).limit(batches.refund.limit);
    await processWithReconciledRows(rows, newRefunds, batches.refund.limit, async (op) => {
      const { order } = op;
      if (order.status === "refunded") return;
      await op.markSweep("refund", now);
      if (order.stripeRefundRequestedIntentId) {
        await resumeWholeRefund(op);
        return;
      }
      for (const item of order.recipients) {
        if (remainingTime() === 0) break;
        if (!item.cancelRequestedAt && (!item.refundRequestedStatus || item.refundedAt)) continue;
        try { await worker.cancelRecipient(op, item); }
        catch (error) {
          recordError(error);
          await op.event("recipient_sweep_interrupted", { index: item.index });
        }
        if (order.stripeRefundRequestedIntentId || op.order.status === "refunded") break;
      }
      await advanceOrderStatus(op, now);
    });
  }).catch(recordError);

  const tracking = withinBudget(batches.tracking.budget, async () => {
    const statuses: RecipientStatus[] = ["pending", "submitted", "printed"];
    const rows = await db.select({ ref: orders.ref }).from(orders).where(and(
      inArray(orders.status, ["submitted", "printed", "paid", "failed"]), isNull(orders.piiPurgedAt),
      sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
        and ${recipients.providerOrderId} is not null and ${inArray(recipients.status, statuses)})`,
    )).orderBy(leastRecentlyChecked("tracking"), asc(orders.id)).limit(batches.tracking.limit);
    let printonePolls = 0;
    await processOrders(rows, async (op) => {
      const { order } = op;
      if (order.status === "refunded" || order.piiPurgedAt || order.stripeRefundRequestedIntentId) return;
      const tracked = order.recipients.filter((item) => item.providerOrderId && statuses.includes(item.status) && !item.cancelRequestedAt);
      const polls = order.mode === "live" ? tracked.filter((item) => (item.provider ?? "printone") === "printone").length : 0;
      // Over budget: leave the order unmarked so it is first in line next run.
      if (polls && printonePolls && printonePolls + polls > PRINTONE_POLLS_PER_SWEEP) return;
      printonePolls += polls;
      await op.markSweep("tracking", now);
      for (const item of order.recipients) {
        if (remainingTime() === 0) break;
        if (!item.providerOrderId || !statuses.includes(item.status) || item.cancelRequestedAt) continue;
        try {
          const adapter = worker.adapterFor(order, item);
          await op.renew();
          const { status } = await adapter.status(item.providerOrderId);
          const next = adapter.name === "printone" && item.status === "printed" && status === "printed"
            && nextPrintRun(item.updatedAt, "printone") <= now ? "mailed" : status;
          if (acceptsTrackingStatus(item.status, next)) await worker.applyProviderStatus(op, item, next);
        } catch (error) {
          recordError(error);
          await op.event("recipient_sweep_interrupted", { index: item.index });
        }
      }
      await advanceOrderStatus(op, now);
    });
  }).catch(recordError);

  const redaction = withinBudget(batches.redaction.budget, async () => {
    const failedNeedsRecovery = sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
      and (${recipients.cancelRequestedAt} is not null or (${pendingRefund})
        or ${recipients.status} in ('pending', 'submitted', 'printed')
        or (${recipients.status} = 'failed' and ${recipients.providerOrderId} is null)))`;
    const rows = await db.select({ ref: orders.ref }).from(orders).where(and(isNull(orders.piiPurgedAt), or(
      eq(orders.status, "expired"),
      and(eq(orders.status, "cancelled"), isNull(orders.paidAt), lte(orders.expiresAt, now)),
      and(inArray(orders.status, TERMINAL_ORDER_STATUSES), lte(orders.terminalAt, retentionBefore),
        or(not(eq(orders.status, "failed")), and(not(failedNeedsRecovery), isNull(orders.stripeRefundRequestedIntentId)))),
    ))).orderBy(asc(orders.terminalAt), asc(orders.id)).limit(batches.redaction.limit);
    await processWithReconciledRows(rows, newlyExpired, batches.redaction.limit, async (op) => {
      const { order } = op;
      const failedNeedsRecovery = order.status === "failed" && (order.stripeRefundRequestedIntentId ||
        order.recipients.some((item) => item.cancelRequestedAt || (item.refundRequestedAt && !item.refundedAt)
          || ["pending", "submitted", "printed"].includes(item.status) || (item.status === "failed" && !item.providerOrderId)));
      if (order.status === "expired" || (order.status === "cancelled" && !order.paidAt && order.expiresAt <= now)
          || (isTerminalOrderStatus(order.status) && order.terminalAt && order.terminalAt <= retentionBefore && !failedNeedsRecovery)) {
        await redact(op, now, storage);
      }
    });
  }).catch(recordError);

  const purgeUploads = withinBudget(batches.uploads.budget, async () => {
    const rows = await db.select({ id: uploads.id, key: uploads.blobKey }).from(uploads).where(lte(uploads.expiresAt, now))
      .orderBy(asc(uploads.expiresAt)).limit(batches.uploads.limit);
    if (rows.length) {
      externalTimeout(Infinity);
      await storage.deletePrivate(rows.map(({ key }) => key));
      await db.delete(uploads).where(inArray(uploads.id, rows.map(({ id }) => id)));
      results.uploadsDeleted = rows.length;
    }
  }).catch(recordError);

  await Promise.all([reconcile, dispatch, refund, tracking, redaction, purgeUploads, purgeIdempotencyKeys()]);
  return results;
}

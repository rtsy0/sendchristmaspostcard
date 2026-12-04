import { and, asc, eq, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { LIMITS } from "@/core/constants";
import { nextPrintRun } from "@/core/cutoffs";
import { transition } from "@/core/order-state";
import type { BlobStore } from "@/server/contracts";
import { db } from "@/server/db/client";
import { orders, recipients, uploads } from "@/server/db/schema";
import type { CheckoutState, OrderPayments } from "@/server/payments/stripe";
import { purgeIdempotencyKeys } from "@/server/security/idempotency";
import { acceptsTrackingStatus, advanceOrderStatus, type createFulfilmentWorker } from "./fulfil";
import { withOrderOperation, type OrderOperation } from "./repo";

export const CHECKOUT_RECONCILE_INTERVAL_MS = 30_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TERMINAL = ["mailed", "refunded", "cancelled", "failed", "expired"] as const;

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

export async function runOrderSweep(now: Date, { storage, payments, worker, reconcileCheckout, resumeWholeRefund }: {
  storage: BlobStore;
  payments: OrderPayments;
  worker: ReturnType<typeof createFulfilmentWorker>;
  reconcileCheckout: (op: OrderOperation, at: Date) => Promise<CheckoutState | null>;
  resumeWholeRefund: (op: OrderOperation) => Promise<void>;
}) {
  const deadline = Date.now() + 40_000;
  const paidBefore = new Date(now.getTime() - 10 * 60 * 1000);
  const retentionBefore = new Date(now.getTime() - LIMITS.piiRetentionDaysAfterFulfilment * DAY_MS);
  const [awaitingPayment, ready, tracking, redacting, expiredUploads] = await Promise.all([
    db.select({ ref: orders.ref }).from(orders).where(and(eq(orders.status, "awaiting_payment"), or(
      and(isNull(orders.stripeCheckoutSessionId), lte(orders.expiresAt, now)),
      and(isNotNull(orders.stripeCheckoutSessionId), lte(orders.createdAt, paidBefore), or(
        isNull(orders.checkoutReconciledAt), lte(orders.checkoutReconciledAt, new Date(now.getTime() - CHECKOUT_RECONCILE_INTERVAL_MS)),
      )),
    ))).orderBy(asc(sql`coalesce(${orders.checkoutReconciledAt}, ${orders.createdAt})`)),
    db.select({ ref: orders.ref }).from(orders).where(and(lte(orders.updatedAt, paidBefore), or(
      inArray(orders.status, ["paid", "failed"]),
      and(isNotNull(orders.stripeRefundRequestedIntentId), sql`${orders.status} <> 'refunded'`),
      sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
        and (${recipients.cancelRequestedAt} is not null or (${recipients.refundRequestedAt} is not null and ${recipients.refundedAt} is null)))`,
    ))).orderBy(asc(orders.updatedAt)).limit(25),
    db.select({ ref: orders.ref }).from(orders).where(and(inArray(orders.status, ["submitted", "printed", "paid", "failed"]),
      sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id}
        and ${recipients.providerOrderId} is not null and ${recipients.status} in ('submitted', 'printed'))`,
    )).orderBy(asc(orders.updatedAt)).limit(50),
    db.select({ ref: orders.ref }).from(orders).where(and(isNull(orders.piiPurgedAt), or(
      eq(orders.status, "expired"),
      and(eq(orders.status, "cancelled"), isNull(orders.paidAt), lte(orders.expiresAt, now)),
      and(inArray(orders.status, TERMINAL), lte(orders.updatedAt, retentionBefore)),
    )))
      .orderBy(asc(orders.updatedAt)).limit(50),
    db.select({ id: uploads.id, key: uploads.blobKey }).from(uploads).where(lte(uploads.expiresAt, now))
      .orderBy(asc(uploads.expiresAt)).limit(50),
  ]);
  const results = { processed: 0, failed: 0, uploadsDeleted: 0 };
  const refs = new Set([...awaitingPayment, ...ready, ...tracking, ...redacting].map(({ ref }) => ref));
  for (const ref of refs) {
    if (Date.now() >= deadline) break;
    try {
      await withOrderOperation(ref, async (op) => {
        const { order } = op;
        if (order.stripeRefundRequestedIntentId && order.status !== "refunded") {
          await resumeWholeRefund(op);
        } else if (order.status === "awaiting_payment") {
          const session = await reconcileCheckout(op, now);
          if (order.status !== "awaiting_payment" || order.expiresAt > now) return;
          if (order.stripeCheckoutSessionId && (!session || session.status === "complete" || session.status === null)) return;
          if (session?.status === "open" && order.stripeCheckoutSessionId) {
            await op.renew();
            await payments.expireCheckout(order.mode, order.stripeCheckoutSessionId);
          }
          await op.update({ status: transition(order.status, "expire") });
          for (const item of order.recipients) await op.updateRecipient(item.index, { status: "cancelled" });
          await redact(op, now, storage);
        } else if (order.status === "failed" && order.updatedAt <= retentionBefore && order.recipients.every((item) =>
          !item.cancelRequestedAt && (!item.refundRequestedAt || item.refundedAt)
          && !["pending", "submitted", "printed"].includes(item.status) && (item.status !== "failed" || item.providerOrderId))) {
          await redact(op, now, storage);
        } else if (["paid", "failed", "submitted", "printed", "held_for_review"].includes(order.status)) {
          for (const item of order.recipients) {
            try {
              if (item.cancelRequestedAt || (item.refundRequestedStatus && !item.refundedAt)) {
                await worker.cancelRecipient(op, item);
              }
              if (!item.providerOrderId || !["submitted", "printed"].includes(item.status)) continue;
              await op.renew();
              const adapter = worker.adapterFor(order, item);
              const { status } = await adapter.status(item.providerOrderId);
              const next = adapter.name === "printone" && item.status === "printed" && status === "printed"
                && nextPrintRun(item.updatedAt) <= now ? "mailed" : status;
              if (acceptsTrackingStatus(item.status, next)) await worker.applyProviderStatus(op, item, next);
            } catch {
              results.failed++;
              await op.event("recipient_sweep_interrupted", { index: item.index });
            }
          }
          await worker.submitPaid(op, now);
          await advanceOrderStatus(op, now);
          // Rotate orders through a bounded daily batch even if there is no update.
          await op.update({});
        } else if (order.status === "expired"
            || (order.status === "cancelled" && !order.paidAt && order.expiresAt <= now)
            || (TERMINAL.some((status) => status === order.status) && order.updatedAt <= retentionBefore)) {
          await redact(op, now, storage);
        }
      });
      results.processed++;
    } catch (error) {
      results.failed++;
      console.warn("Order sweep step failed", { code: error instanceof Error ? error.name : "unknown" });
    }
  }
  if (expiredUploads.length && Date.now() < deadline) {
    await storage.deletePrivate(expiredUploads.map(({ key }) => key));
    await db.delete(uploads).where(inArray(uploads.id, expiredUploads.map(({ id }) => id)));
    results.uploadsDeleted = expiredUploads.length;
  }
  if (Date.now() < deadline) {
    try { await worker.purgeProviderFiles(); }
    catch { results.failed++; }
  }
  await purgeIdempotencyKeys();
  return results;
}

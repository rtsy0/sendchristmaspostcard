import { frontProfileOf, printProfileFor, type Mode, type ProviderName, type RecipientStatus } from "@/core/constants";
import { addressRequirements } from "@/core/countries";
import { hasOfferedFormat } from "@/core/schemas";
import { canTransition, transition } from "@/core/order-state";
import { AppError, type BlobStore, type Moderator, type ProviderItemStatus, type RenderSpec, type ResolvedFront } from "@/server/contracts";
import type { RecipientRow } from "@/server/db/schema";
import type { OrderFulfilmentProvider } from "@/server/fulfillment/submission";
import type { OrderPayments } from "@/server/payments/stripe";
import { externalTimeout } from "@/server/http/deadline";
import { renderer } from "@/server/render";
import { newBlobKey } from "@/server/storage/blob";
import { allocatedRefundAmount, markFullyRefunded, readChargeRefund, refundWholePayment } from "./refunds";
import { storeChargeRefund, type OrderOperation, type OrderRecord } from "./repo";

// Stop short of the providers' 24-hour idempotency window, including slow attempts.
export const SAFE_RETRY_MS = 23 * 60 * 60 * 1000;
const FIRST_RETRY_MS = 15 * 60 * 1000;
const MAX_RETRY_MS = 4 * 60 * 60 * 1000;

type RefundStatus = NonNullable<RecipientRow["refundRequestedStatus"]>;
export type ProviderForOrder = (
  mode: Mode, provider: ProviderName | "mock", readBlob: (key: string) => Promise<Buffer>, legacyTestOrder?: boolean,
) => OrderFulfilmentProvider;

class DispatchBlocked extends Error {}

function possibleDispatch(item: RecipientRow) {
  // Before the dispatch checkpoint was introduced, the start timestamp was written just before adapter invocation.
  return item.submitDispatchedAt ?? (item.submitAttempts === 0 ? item.submitStartedAt : null);
}

export function dispatchAllowed(mode: Mode) {
  return mode !== "live" || process.env.LIVE_MODE_ENABLED === "true";
}

export async function advanceOrderStatus(op: OrderOperation, at = new Date()) {
  const { order } = op;
  const active = order.recipients.filter(({ status }) => status !== "cancelled" && status !== "rejected");
  if (active.some(({ status }) => status === "pending") || order.recipients.some((item) => item.refundRequestedAt && !item.refundedAt)) return;
  if (!active.length) {
    if (canTransition(order.status, "refund")) await op.update({ status: transition(order.status, "refund") });
    return;
  }
  if (active.some(({ status }) => status === "failed")) {
    if (canTransition(order.status, "fail")) await op.update({ status: transition(order.status, "fail") });
    return;
  }
  if (active.every(({ providerOrderId }) => providerOrderId) && canTransition(order.status, "submitted")) {
    await op.update({ status: transition(order.status, "submitted"), submittedAt: order.submittedAt ?? at });
  }
  if (active.every(({ status }) => status === "mailed") && canTransition(order.status, "mailed")) {
    await op.update({ status: transition(order.status, "mailed") });
  } else if (active.every(({ status }) => status === "printed" || status === "mailed") && canTransition(order.status, "printed")) {
    await op.update({ status: transition(order.status, "printed") });
  }
}

export function acceptsTrackingStatus(current: RecipientStatus, next: RecipientStatus) {
  if (current === next || current === "cancelled" || current === "rejected" || current === "failed") return false;
  if (next === "cancelled" || next === "rejected") return current === "pending" || current === "submitted";
  if (next === "failed") return true;
  const progression: RecipientStatus[] = ["pending", "submitted", "printed", "mailed"];
  return progression.includes(next) && progression.indexOf(next) > progression.indexOf(current);
}

export function createFulfilmentWorker({ storage, payments, moderation, provider, readBlob, now }: {
  storage: BlobStore;
  payments: OrderPayments;
  moderation: Moderator;
  provider: ProviderForOrder;
  readBlob: (key: string) => Promise<Buffer>;
  now: () => Date;
}) {
  function adapterFor(order: OrderRecord, item: RecipientRow) {
    const route = item.provider ?? "printone";
    const testPrintOne = order.mode === "test" && route === "printone";
    const legacyTestOrder = testPrintOne && Boolean(item.providerOrderId || possibleDispatch(item));
    const name = testPrintOne && !legacyTestOrder ? "mock" : route;
    const adapter = provider(order.mode, name, readBlob, legacyTestOrder);
    if ((item.provider || legacyTestOrder) && name !== adapter.name) {
      throw new AppError("fulfilment_error", "The provider for this submitted postcard is unavailable.", { status: 503, retryable: true });
    }
    return adapter;
  }

  async function refundRecipient(op: OrderOperation, item: RecipientRow, status: RefundStatus, receipt?: Partial<RecipientRow>) {
    const { order } = op;
    const intent = order.stripePaymentIntentId;
    if (!intent) throw new AppError("payment_provider_error", "Payment reference is missing.", { status: 502 });
    if (item.refundedAt) return;
    const requestedAt = item.refundRequestedAt;
    if (!requestedAt) {
      await op.updateRecipient(item.index, { ...receipt, status, refundRequestedStatus: status, refundRequestedAt: now(), cancelRequestedAt: null });
    }
    const refund = await readChargeRefund(op, payments, intent);
    if (refund.full) {
      await markFullyRefunded(op, intent);
      return;
    }
    const key = `scp-item-refund-${order.id}-${item.index}`;
    const unallocated = refund.amount > allocatedRefundAmount(order);
    if (requestedAt && (unallocated || now().getTime() - requestedAt.getTime() >= SAFE_RETRY_MS)) {
      await op.renew();
      if (await payments.findRefund(order.mode, intent, key) === item.unitAmount) {
        await op.updateRecipient(item.index, { refundedAt: now() });
        return;
      }
    }
    if (unallocated || refund.balance < item.unitAmount) {
      // The charge has no card-level information for external refunds. Once every card is
      // confirmed unsent, the unpaid credit can safely be settled at the order level.
      if (order.recipients.every((recipient) => ["cancelled", "rejected"].includes(recipient.status))) {
        await refundWholePayment(op, payments, intent);
      }
      return;
    }
    await op.renew();
    await payments.refund(order.mode, intent, key, item.unitAmount);
    await op.updateRecipient(item.index, { refundedAt: now() });
  }

  async function applyProviderStatus(op: OrderOperation, item: RecipientRow, status: RecipientStatus) {
    if (status === "cancelled" || status === "rejected") await refundRecipient(op, item, status);
    else await op.updateRecipient(item.index, { status });
  }

  async function recordAcceptance(op: OrderOperation, item: RecipientRow, accepted: ProviderItemStatus) {
    const { providerOrderId, status } = accepted;
    const receipt = { providerOrderId, submitRetryAt: null };
    if (status === "cancelled" || status === "rejected") await refundRecipient(op, item, status, receipt);
    else await op.updateRecipient(item.index, { ...receipt, status });
  }

  async function lookupSubmission(op: OrderOperation, item: RecipientRow, dispatchedAt: Date, confirmedUnsent = false) {
    if (item.provider === "stannp" && item.submitAttempts === 0 && op.order.mode === "live") return undefined;
    await op.renew();
    let found;
    try {
      const adapter = adapterFor(op.order, item);
      found = await adapter.lookupSubmission?.({
        mode: op.order.mode, ref: op.order.ref, index: item.index, dispatchedAt, now: now(),
      });
    } catch (error) {
      if (!confirmedUnsent) throw error;
      await op.event("provider_lookup_failed", { index: item.index, code: error instanceof AppError ? error.code : "unknown" });
      return undefined;
    }
    if (found && (found.recipientIndex !== item.index || !found.providerOrderId)) return undefined;
    if (found) await recordAcceptance(op, item, found);
    return found;
  }

  async function cancelRecipient(op: OrderOperation, item: RecipientRow) {
    if (item.refundRequestedStatus && !item.refundedAt) {
      await refundRecipient(op, item, item.refundRequestedStatus);
      return true;
    }
    if (["cancelled", "rejected", "printed", "mailed"].includes(item.status)) return false;
    const dispatchedAt = possibleDispatch(item);
    if (!item.providerOrderId && dispatchedAt) {
      const found = await lookupSubmission(op, item, dispatchedAt);
      if (found === undefined || (found === null && now().getTime() - dispatchedAt.getTime() < SAFE_RETRY_MS)) return false;
      if (found && (found.status === "cancelled" || found.status === "rejected")) return true;
      if (found && (found.status === "printed" || found.status === "mailed")) return false;
    }
    if (item.providerOrderId) {
      const adapter = adapterFor(op.order, item);
      if (item.cancelRequestedAt) {
        await op.renew();
        const { status } = await adapter.status(item.providerOrderId);
        if (status === "cancelled" || status === "rejected") {
          await applyProviderStatus(op, item, status);
          return true;
        }
        if (status === "printed" || status === "mailed") {
          await op.updateRecipient(item.index, { status, cancelRequestedAt: null });
          return false;
        }
      } else {
        await op.updateRecipient(item.index, { cancelRequestedAt: now() });
      }
      await op.renew();
      if (!(await adapter.cancel(item.providerOrderId)).cancelled) {
        await op.updateRecipient(item.index, { cancelRequestedAt: null });
        return false;
      }
    }
    await refundRecipient(op, item, "cancelled");
    return true;
  }

  async function adminRefund(op: OrderOperation, item: RecipientRow, confirmedUnsent: boolean) {
    if (item.refundRequestedStatus && !item.refundedAt) {
      await refundRecipient(op, item, item.refundRequestedStatus);
      return true;
    }
    if (!["pending", "failed"].includes(item.status)) return false;
    if (item.providerOrderId) {
      const adapter = adapterFor(op.order, item);
      await op.renew();
      const { status } = await adapter.status(item.providerOrderId);
      if (status !== "cancelled" && status !== "rejected") return false;
      await applyProviderStatus(op, item, status);
      return true;
    }
    const dispatchedAt = possibleDispatch(item);
    if (dispatchedAt) {
      const found = await lookupSubmission(op, item, dispatchedAt, confirmedUnsent);
      if (found) return found.status === "cancelled" || found.status === "rejected";
      if (!confirmedUnsent && (found === undefined || now().getTime() - dispatchedAt.getTime() < SAFE_RETRY_MS)) return false;
    }
    await refundRecipient(op, item, "cancelled");
    return true;
  }

  async function submitPaid(op: OrderOperation, at = now(), recipientIndex?: number) {
    const { order, update, renew } = op;
    const intent = order.stripePaymentIntentId;
    if (!["paid", "failed"].includes(order.status) || order.piiPurgedAt || !intent || order.stripeRefundRequestedIntentId === intent) return;

    async function prepareFront(): Promise<ResolvedFront> {
      if (order.card.front.type !== "photo") return order.card.front;
      if (!order.photoKey) throw new AppError("fulfilment_error", "The prepared photo is unavailable.", { status: 503, retryable: true });
      externalTimeout(Infinity);
      return { ...order.card.front, image: await readBlob(order.photoKey) };
    }
    let front: Promise<ResolvedFront> | undefined;
    let checkedModeration = Boolean(order.reviewApprovedAt);
    const getFront = () => front ??= prepareFront();

    for (const item of order.recipients) {
      if ((recipientIndex !== undefined && item.index !== recipientIndex) || item.providerOrderId || !["pending", "failed"].includes(item.status) || item.refundRequestedAt || item.cancelRequestedAt) continue;
      const dispatchedAt = possibleDispatch(item);
      const windowStartedAt = dispatchedAt ?? item.submitStartedAt;
      const outsideWindow = windowStartedAt && at.getTime() - windowStartedAt.getTime() >= SAFE_RETRY_MS;
      if (dispatchedAt && !outsideWindow && recipientIndex === undefined) continue;
      if (!outsideWindow && recipientIndex === undefined && item.submitRetryAt && item.submitRetryAt > at) continue;
      try {
        if (outsideWindow || dispatchedAt) {
          const outcome = dispatchedAt ? await lookupSubmission(op, item, dispatchedAt) : null;
          if (outsideWindow && outcome === null) await refundRecipient(op, item, "cancelled");
          else if (outcome === undefined && item.status !== "failed") {
            await op.updateRecipient(item.index, { status: "failed" });
            await op.event("fulfilment_reconciliation_required", { index: item.index });
          }
          continue;
        }
        if (!dispatchAllowed(order.mode)) continue;
        if (!hasOfferedFormat(order.card)) {
          // A row from before A6-only (e.g. format "square"): we no longer print it, so refund the card.
          await refundRecipient(op, item, "rejected");
          await op.event("recipient_retired_format_refunded", { index: item.index, format: order.card.format });
          continue;
        }
        const attempts = item.submitAttempts + 1;
        const delay = Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** (attempts - 1));
        await op.updateRecipient(item.index, {
          submitStartedAt: item.submitStartedAt ?? at, submitAttempts: attempts, submitRetryAt: new Date(at.getTime() + delay),
        });
        const adapter = adapterFor(order, item);
        const resolvedFront = await getFront();
        if (!checkedModeration && order.status === "paid") {
          const storedReview = order.moderation && order.moderation.decision !== "allow" ? order.moderation : null;
          if (!storedReview && resolvedFront.type === "photo") await renew();
          const verdict = storedReview ?? (resolvedFront.type === "photo" ? await moderation.checkImage(resolvedFront.image) : null);
          if (verdict && verdict.decision !== "allow") {
            await op.updateRecipient(item.index, { submitStartedAt: null, submitAttempts: 0, submitRetryAt: null });
            await update({ moderation: verdict, status: transition(order.status, "hold") });
            await op.event("held_for_review");
            return;
          }
          checkedModeration = true;
        }
        const route = item.provider && item.provider !== "mock" ? item.provider : "printone";
        const { country } = item.address;
        // print.one picks its address overlay by destination. Re-derive its profile so rows stored before the
        // destination variants existed (printone_a6 for a German address) still print clear of the overlay.
        const printProfile = route === "printone" ? printProfileFor(route, order.card.format, country)
          : item.printProfile ?? printProfileFor(route, order.card.format);
        const address = route === "printone" && !item.address.postalCode && !addressRequirements(country).postalCode
          ? { ...item.address, postalCode: "00000" } : item.address;
        await renew();
        if (adapter.validateAddress && !(await adapter.validateAddress(address)).valid) {
          throw new AppError("address_invalid", "The provider could not verify the recipient address.", { status: 422 });
        }
        const artwork: RenderSpec = { ...order.card, front: resolvedFront, purpose: "print", printProfile, message: item.message };
        // Destination variants share their front artwork, so one front is rendered per front profile.
        const frontProfile = frontProfileOf(printProfile);
        let frontKey = order.profileFrontKeys[frontProfile];
        if (!frontKey) {
          const bytes = await renderer.renderFront({ ...artwork, printProfile: frontProfile });
          externalTimeout(Infinity);
          const stored = await storage.putPrivate(newBlobKey(order.mode, "print", "png"), bytes, "image/png");
          frontKey = stored.key;
          await update({ profileFrontKeys: { ...order.profileFrontKeys, [frontProfile]: frontKey } });
        }
        let backKey = item.backPrintKey;
        if (!backKey) {
          const bytes = await renderer.renderBack(artwork);
          externalTimeout(Infinity);
          const stored = await storage.putPrivate(newBlobKey(order.mode, "print", "png"), bytes, "image/png");
          backKey = stored.key;
          await op.updateRecipient(item.index, { backPrintKey: backKey });
        }

        async function beforeDispatch() {
          if (!dispatchAllowed(order.mode)) throw new DispatchBlocked();
          const refund = await readChargeRefund(op, payments, intent!);
          if (refund.full) {
            await markFullyRefunded(op, intent!);
            throw new DispatchBlocked();
          }
          if (refund.amount > allocatedRefundAmount(order) || order.recipients.some((recipient) => recipient.refundRequestedAt && !recipient.refundedAt)) {
            throw new DispatchBlocked();
          }
          if (!dispatchAllowed(order.mode)) throw new DispatchBlocked();
          if (!await op.markDispatch(item.index, adapter.name, now(), intent!, refund)) {
            const saved = await storeChargeRefund(order.ref, order.mode, intent!, { amount: 0, full: false });
            if (saved?.refunds[intent!]?.full) await markFullyRefunded(op, intent!);
            throw new DispatchBlocked();
          }
        }

        if (!adapter.tracksDispatch) await beforeDispatch();
        externalTimeout(Infinity);
        const [accepted] = await adapter.submit({
          ref: order.ref, mode: order.mode, format: order.card.format, orientation: order.card.orientation, printProfile,
          items: [{ recipientIndex: item.index, address, frontKey, backKey }],
        }, beforeDispatch);
        if (!accepted || accepted.recipientIndex !== item.index || !accepted.providerOrderId) {
          throw new AppError("fulfilment_error", "The provider returned no matching postcard reference.", { status: 502, retryable: true });
        }
        await recordAcceptance(op, item, accepted);
      } catch (error) {
        if (error instanceof DispatchBlocked) return;
        if (error instanceof AppError && error.code === "address_invalid") {
          await refundRecipient(op, item, "rejected");
          await op.event("recipient_address_refunded", { index: item.index });
          continue;
        }
        if (outsideWindow && item.status !== "failed" && !item.refundRequestedAt) {
          await op.updateRecipient(item.index, { status: "failed" });
        }
        await op.event("fulfilment_attempt_interrupted", { index: item.index });
      }
    }
    await advanceOrderStatus(op, at);
  }

  async function adminRetry(op: OrderOperation, item: RecipientRow) {
    if ((item.refundRequestedAt && !item.refundedAt) || item.cancelRequestedAt) {
      await cancelRecipient(op, item);
    } else if (item.providerOrderId && (item.status === "failed" || item.status === "pending")) {
      const adapter = adapterFor(op.order, item);
      await op.renew();
      const { status } = await adapter.status(item.providerOrderId);
      await applyProviderStatus(op, item, status);
    } else {
      await submitPaid(op, now(), item.index);
    }
  }

  return { adapterFor, refundRecipient, applyProviderStatus, cancelRecipient, adminRefund, adminRetry, submitPaid };
}

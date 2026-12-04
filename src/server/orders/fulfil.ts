import { MODES, printProfileFor, type Mode, type ProviderName, type RecipientStatus } from "@/core/constants";
import { addressRequirements } from "@/core/countries";
import { canTransition, transition } from "@/core/order-state";
import { AppError, type BlobStore, type FulfilmentProvider, type Moderator, type RenderSpec, type ResolvedFront } from "@/server/contracts";
import type { RecipientRow } from "@/server/db/schema";
import type { OrderPayments } from "@/server/payments/stripe";
import { renderer } from "@/server/render";
import { newBlobKey } from "@/server/storage/blob";
import { markFullyRefunded, readChargeRefund } from "./refunds";
import type { OrderOperation, OrderRecord } from "./repo";

// Stop short of the providers' 24-hour idempotency window, including slow attempts.
const SAFE_RETRY_MS = 23 * 60 * 60 * 1000;

export type ProviderForOrder = (mode: Mode, provider: ProviderName | "mock", readBlob: (key: string) => Promise<Buffer>) => FulfilmentProvider;

export function advanceOrderStatus({ order, update }: OrderOperation) {
  const active = order.recipients.filter(({ status }) => status !== "cancelled" && status !== "rejected");
  if (active.some(({ status }) => status === "pending")) return;
  if (!active.length && (order.status === "paid" || order.status === "submitted")) return update({ status: "refunded" });
  if (active.some(({ status }) => status === "failed") && canTransition(order.status, "fail")) {
    return update({ status: transition(order.status, "fail") });
  }
  if (active.length && active.every(({ status }) => status === "mailed") && canTransition(order.status, "mailed")) {
    return update({ status: transition(order.status, "mailed") });
  }
  if (active.length && active.every(({ status }) => status === "printed" || status === "mailed") && canTransition(order.status, "printed")) {
    return update({ status: transition(order.status, "printed") });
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
    const name = item.provider ?? "printone";
    const adapter = provider(order.mode, name, readBlob);
    if (item.provider && name !== adapter.name) {
      throw new AppError("fulfilment_error", "The provider for this submitted postcard is unavailable.", { status: 503, retryable: true });
    }
    return adapter;
  }

  async function refundRecipient(op: OrderOperation, item: RecipientRow) {
    const { order } = op;
    if (!order.stripePaymentIntentId) throw new AppError("payment_provider_error", "Payment reference is missing.", { status: 502 });
    if (item.refundedAt) return;
    await op.renew();
    await payments.refund(order.mode, order.stripePaymentIntentId, `scp-item-refund-${order.id}-${item.index}`, item.unitAmount);
    await op.updateRecipient(item.index, { refundedAt: now() });
  }

  async function submitPaid(op: OrderOperation) {
    const { order, update, renew } = op;
    const intent = order.stripePaymentIntentId;
    if (order.status !== "paid" || !intent || order.stripeRefundRequestedIntentId === intent) return;
    if (order.mode === "live" && process.env.LIVE_MODE_ENABLED !== "true") return;
    let front: ResolvedFront;
    if (order.card.front.type === "photo") {
      if (!order.photoKey) throw new AppError("fulfilment_error", "The prepared photo is unavailable.", { status: 503, retryable: true });
      const image = await readBlob(order.photoKey);
      front = { ...order.card.front, image };
    } else front = order.card.front;

    if (!order.reviewApprovedAt) {
      const storedReview = order.moderation && order.moderation.decision !== "allow" ? order.moderation : null;
      if (!storedReview && front.type === "photo") await renew();
      const verdict = storedReview ?? (front.type === "photo" ? await moderation.checkImage(front.image) : null);
      if (verdict && verdict.decision !== "allow") {
        await renew();
        await update({ moderation: verdict, status: transition(order.status, "hold") });
        await op.event("held_for_review");
        return;
      }
    }

    for (const item of order.recipients) {
      if (item.providerOrderId || item.status !== "pending") continue;
      const adapter = adapterFor(order, item);
      if (item.submitStartedAt && now().getTime() - item.submitStartedAt.getTime() >= SAFE_RETRY_MS) {
        await op.updateRecipient(item.index, { status: "failed" });
        await op.event("fulfilment_reconciliation_required", { index: item.index });
        continue;
      }
      const route = item.provider && item.provider !== "mock" ? item.provider : "printone";
      const printProfile = item.printProfile ?? printProfileFor(route, order.card.format);
      const { country } = item.address;
      const address = adapter.name === "printone" && !item.address.postalCode && !addressRequirements(country).postalCode
        ? { ...item.address, postalCode: "00000" } : item.address;
      try {
        await renew();
        if (!item.submitStartedAt && adapter.validateAddress && !(await adapter.validateAddress(address)).valid) {
          throw new AppError("address_invalid", "The provider could not verify the recipient address.", { status: 422 });
        }
        const artwork: RenderSpec = { ...order.card, front, purpose: "print", printProfile, message: item.message };
        let frontKey = order.profileFrontKeys[printProfile];
        if (!frontKey) {
          const bytes = await renderer.renderFront(artwork);
          const stored = await storage.putPrivate(newBlobKey(order.mode, "print", "png"), bytes, "image/png");
          frontKey = stored.key;
          await update({ profileFrontKeys: { ...order.profileFrontKeys, [printProfile]: frontKey } });
        }
        let backKey = item.backPrintKey;
        if (!backKey) {
          const bytes = await renderer.renderBack(artwork);
          const stored = await storage.putPrivate(newBlobKey(order.mode, "print", "png"), bytes, "image/png");
          backKey = stored.key;
          await op.updateRecipient(item.index, { backPrintKey: backKey });
        }
        const refund = await readChargeRefund(op, payments, intent);
        if (refund.full) {
          await markFullyRefunded(op, intent);
          return;
        }
        const allocatedRefund = order.recipients.reduce((total, recipient) => total + (recipient.refundedAt ? recipient.unitAmount : 0), 0);
        if (refund.amount > allocatedRefund) return;
        if (!item.submitStartedAt) await op.updateRecipient(item.index, { provider: adapter.name, submitStartedAt: now() });
        await renew();
        const [accepted] = await adapter.submit({
          ref: order.ref, mode: order.mode, format: order.card.format, orientation: order.card.orientation, printProfile,
          items: [{ recipientIndex: item.index, address, frontKey, backKey }],
        });
        if (!accepted || accepted.recipientIndex !== item.index || !accepted.providerOrderId) {
          throw new AppError("fulfilment_error", "The provider returned no matching postcard reference.", { status: 502, retryable: true });
        }
        if (accepted.status === "cancelled" || accepted.status === "rejected") await refundRecipient(op, item);
        await op.updateRecipient(item.index, { provider: adapter.name, providerOrderId: accepted.providerOrderId, status: accepted.status });
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== "address_invalid") throw error;
        await refundRecipient(op, item);
        await op.updateRecipient(item.index, { status: "rejected" });
        await op.event("recipient_address_refunded", { index: item.index });
      }
    }
    await advanceOrderStatus(op);
    if (order.status === "paid" && order.recipients.every(({ status }) => status !== "pending")) {
      await update({ status: transition(order.status, "submitted"), submittedAt: now() });
      await advanceOrderStatus(op);
    }
  }

  async function purgeProviderFiles() {
    for (const mode of MODES) {
      if (mode === "live" && process.env.LIVE_MODE_ENABLED !== "true") continue;
      const adapter = provider(mode, "printone", readBlob);
      if ("purgeOldFiles" in adapter && typeof adapter.purgeOldFiles === "function") await adapter.purgeOldFiles();
    }
  }

  return { adapterFor, refundRecipient, submitPaid, purgeProviderFiles };
}

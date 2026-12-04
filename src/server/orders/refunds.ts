import { transition } from "@/core/order-state";
import { AppError } from "@/server/contracts";
import type { OrderPayments, RefundableCharge } from "@/server/payments/stripe";
import { storeChargeRefund, type OrderOperation, type OrderRecord } from "./repo";

export async function readChargeRefund(op: OrderOperation, payments: OrderPayments, intent: string): Promise<RefundableCharge> {
  const { order } = op;
  const known = order.stripeChargeRefunds[intent];
  if (known?.full) return { ...known, balance: 0 };
  await op.renew();
  const observed = await payments.readChargeRefund(order.mode, intent);
  const stored = await storeChargeRefund(order.ref, order.mode, intent, observed);
  const latest = stored?.refunds[intent] ?? observed;
  return { ...latest, balance: latest.full ? 0 : Math.max(0, observed.balance - (latest.amount - observed.amount)) };
}

export async function markFullyRefunded(op: OrderOperation, intent: string) {
  const { order } = op;
  for (const item of order.recipients) {
    if (item.refundRequestedAt && !item.refundedAt) await op.updateRecipient(item.index, { refundedAt: new Date() });
    if (["pending", "failed"].includes(item.status) && !item.providerOrderId && !item.submitDispatchedAt
        && (!item.submitStartedAt || item.submitAttempts > 0)) {
      await op.updateRecipient(item.index, { status: order.stripeRefundDisposition ?? "cancelled" });
    }
  }
  if (order.status !== "refunded") {
    await op.update({ stripePaymentIntentId: intent, status: transition(order.status, "refund"), stripeCheckoutUrl: null });
  }
}

export function allocatedRefundAmount(order: OrderRecord) {
  return order.recipients.reduce((total, item) => total + (
    item.refundedAt || (!item.refundRequestedAt && ["cancelled", "rejected"].includes(item.status)) ? item.unitAmount : 0
  ), 0);
}

export async function refundWholePayment(op: OrderOperation, payments: OrderPayments,
  intent = op.order.stripePaymentIntentId, disposition: "cancelled" | "rejected" = "cancelled") {
  const { order } = op;
  if (!intent) throw new AppError("payment_provider_error", "Payment reference is missing.", { status: 502 });
  if (order.stripeRefundRequestedIntentId !== intent) {
    await op.update({ stripeRefundRequestedIntentId: intent, stripeRefundDisposition: disposition });
  }
  const refund = await readChargeRefund(op, payments, intent);
  if (refund.balance > 0) {
    await op.renew();
    const key = `scp-full-refund-${order.id}-${intent}`;
    // Keep the original operation key and request shape for existing whole refunds.
    if (refund.amount === 0) await payments.refund(order.mode, intent, key);
    else await payments.refund(order.mode, intent, `${key}-remaining-${refund.balance}`, refund.balance);
  }
  await markFullyRefunded(op, intent);
}

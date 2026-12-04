import { transition } from "@/core/order-state";
import type { OrderPayments } from "@/server/payments/stripe";
import { storeChargeRefund, type OrderOperation } from "./repo";

export async function readChargeRefund(op: OrderOperation, payments: OrderPayments, intent: string) {
  const { order } = op;
  const known = order.stripeChargeRefunds[intent];
  if (known?.full) return known;
  await op.renew();
  const observed = await payments.readChargeRefund(order.mode, intent);
  const stored = await storeChargeRefund(order.ref, order.mode, intent, observed);
  return stored?.refunds[intent] ?? observed;
}

export async function markFullyRefunded(op: OrderOperation, intent: string) {
  const { order } = op;
  for (const item of order.recipients) {
    if (["pending", "failed"].includes(item.status) && !item.providerOrderId && !item.submitDispatchedAt
        && (!item.submitStartedAt || item.submitAttempts > 0)) {
      await op.updateRecipient(item.index, { status: order.stripeRefundDisposition ?? "cancelled" });
    }
  }
  if (order.status !== "refunded") {
    await op.update({ stripePaymentIntentId: intent, status: transition(order.status, "refund"), stripeCheckoutUrl: null });
  }
}

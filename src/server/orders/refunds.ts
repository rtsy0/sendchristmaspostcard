import { transition } from "@/core/order-state";
import type { ChargeRefund, OrderPayments } from "@/server/payments/stripe";
import type { OrderOperation } from "./repo";

export async function recordChargeRefund(op: OrderOperation, intent: string, observed: ChargeRefund) {
  const { order } = op;
  const previous = order.stripeChargeRefunds[intent];
  const refund = {
    amount: Math.max(previous?.amount ?? 0, observed.amount),
    full: Boolean(previous?.full || observed.full),
  };
  if ((refund.amount || refund.full) && (refund.amount !== previous?.amount || refund.full !== previous?.full)) {
    await op.update({ stripeChargeRefunds: { ...order.stripeChargeRefunds, [intent]: refund } });
  }
  return refund;
}

export async function readChargeRefund(op: OrderOperation, payments: OrderPayments, intent: string) {
  const { order } = op;
  const known = order.stripeChargeRefunds[intent];
  if (known?.full) return known;
  await op.renew();
  return recordChargeRefund(op, intent, await payments.readChargeRefund(order.mode, intent));
}

export async function markFullyRefunded(op: OrderOperation, intent: string) {
  const { order } = op;
  if (order.status !== "refunded") {
    await op.update({ stripePaymentIntentId: intent, status: transition(order.status, "refund"), stripeCheckoutUrl: null });
  }
  for (const item of order.recipients) {
    if (item.status === "pending" && !item.submitStartedAt && !item.providerOrderId) {
      await op.updateRecipient(item.index, { status: "cancelled" });
    }
  }
}

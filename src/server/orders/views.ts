import { money } from "@/core/money";
import type { OrderView } from "@/core/schemas";
import { SITE_URL } from "@/lib/site";
import { checkoutLink } from "./checkout-link";
import type { OrderRecord } from "./repo";

export const PREVIEW_KEY_RE = /^(test|live)\/preview\/([a-f0-9]{32})\.png$/;

export function previewUrl(key: string): string {
  const id = PREVIEW_KEY_RE.exec(key)?.[2];
  if (!id) throw new Error("Invalid private preview key");
  return `${SITE_URL}/api/v1/previews/${id}.png`;
}

type RecipientView = OrderView["recipients"][number] & { refundStatus?: "pending" | "refunded" };

export function orderView(order: OrderRecord, now: Date): OrderView {
  const payable = order.status === "awaiting_payment" && order.expiresAt > now;
  const checkoutUrl = payable && order.stripeCheckoutSessionId && order.stripeCheckoutUrl
    && order.stripeCheckoutExpiresAt && order.stripeCheckoutExpiresAt > now
    ? checkoutLink(order.stripeCheckoutSessionId) : null;
  return {
    ref: order.ref,
    mode: order.mode,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    total: money(order.totalAmount, order.currency),
    cards: order.recipients.length,
    recipients: order.recipients.map(({ index, country, status, refundedAt, refundRequestedAt }) => {
      const view: RecipientView = { index, country, status };
      if (refundedAt || (order.status === "refunded" && ["cancelled", "rejected"].includes(status))) view.refundStatus = "refunded";
      else if (refundRequestedAt) view.refundStatus = "pending";
      return view;
    }),
    statusUrl: `${SITE_URL}/o/${order.ref}`,
    checkoutUrl,
    frontPreviewUrl: order.frontPreviewKey && order.expiresAt > now ? previewUrl(order.frontPreviewKey) : null,
    nextActions: payable
      ? checkoutUrl
        ? ["Show the previews to the user", "Send the user checkoutUrl to pay", "Poll get_order_status"]
        : ["Get a fresh checkout link", "Poll get_order_status"]
      : ["paid", "held_for_review", "submitted", "printed"].includes(order.status) ? ["Poll get_order_status"] : [],
  };
}

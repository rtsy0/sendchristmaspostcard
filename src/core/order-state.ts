/** Order lifecycle state machine. Pure. */
import type { OrderStatus } from "./constants";
import { AppError } from "@/server/contracts";

export const TERMINAL_ORDER_STATUSES = ["mailed", "refunded", "cancelled", "failed", "expired"] as const;

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return TERMINAL_ORDER_STATUSES.some((terminal) => terminal === status);
}

export const ORDER_EVENTS = [
  "paid",
  "hold",
  "approve",
  "reject",
  "submitted",
  "printed",
  "mailed",
  "cancel",
  "refund",
  "fail",
  "expire",
] as const;
export type OrderEvent = (typeof ORDER_EVENTS)[number];

const TRANSITIONS: Record<OrderStatus, Partial<Record<OrderEvent, OrderStatus>>> = {
  awaiting_payment: { refund: "refunded", paid: "paid", cancel: "cancelled", expire: "expired" },
  paid: { refund: "refunded", hold: "held_for_review", submitted: "submitted", cancel: "cancelled", fail: "failed" },
  held_for_review: { refund: "refunded", approve: "paid", reject: "refunded", cancel: "cancelled" },
  submitted: { printed: "printed", mailed: "mailed", fail: "failed", refund: "refunded" },
  printed: { refund: "refunded", mailed: "mailed" },
  cancelled: { refund: "refunded" },
  failed: { refund: "refunded", submitted: "submitted" },
  mailed: { refund: "refunded" },
  refunded: {},
  expired: { refund: "refunded" },
};

export function canTransition(from: OrderStatus, event: OrderEvent): boolean {
  return TRANSITIONS[from]?.[event] !== undefined;
}

/** Next status, or throws AppError (order_not_cancellable / order_not_payable / internal_error) with status 409. */
export function transition(from: OrderStatus, event: OrderEvent): OrderStatus {
  const to = TRANSITIONS[from]?.[event];
  if (to) return to;
  const code = event === "cancel" ? "order_not_cancellable" : event === "paid" ? "order_not_payable" : "internal_error";
  throw new AppError(code, `Illegal order transition: ${from} + ${event}.`, {
    status: 409,
    details: { from, event },
  });
}

import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, type OrderStatus } from "./constants";
import { ORDER_EVENTS, canTransition, transition, type OrderEvent } from "./order-state";
import { AppError } from "@/server/contracts";

const LEGAL: Array<[OrderStatus, OrderEvent, OrderStatus]> = [
  ["expired", "refund", "refunded"],
  ["mailed", "refund", "refunded"],
  ["printed", "refund", "refunded"],
  ["held_for_review", "refund", "refunded"],
  ["paid", "refund", "refunded"],
  ["awaiting_payment", "refund", "refunded"],
  ["awaiting_payment", "paid", "paid"],
  ["awaiting_payment", "cancel", "cancelled"],
  ["awaiting_payment", "expire", "expired"],
  ["paid", "hold", "held_for_review"],
  ["paid", "submitted", "submitted"],
  ["paid", "cancel", "cancelled"],
  ["paid", "fail", "failed"],
  ["held_for_review", "approve", "paid"],
  ["held_for_review", "reject", "refunded"],
  ["held_for_review", "cancel", "cancelled"],
  ["submitted", "printed", "printed"],
  ["submitted", "mailed", "mailed"],
  ["submitted", "fail", "failed"],
  ["submitted", "refund", "refunded"],
  ["printed", "mailed", "mailed"],
  ["cancelled", "refund", "refunded"],
  ["failed", "refund", "refunded"],
  ["failed", "submitted", "submitted"],
];

describe("transition", () => {
  it.each(LEGAL)("%s + %s → %s", (from, event, to) => {
    expect(transition(from, event)).toBe(to);
    expect(canTransition(from, event)).toBe(true);
  });

  it("paid + cancel → cancelled", () => {
    expect(transition("paid", "cancel")).toBe("cancelled");
  });

  it("submitted + cancel throws order_not_cancellable", () => {
    expect(() => transition("submitted", "cancel")).toThrow(AppError);
    try {
      transition("submitted", "cancel");
    } catch (e) {
      expect((e as AppError).code).toBe("order_not_cancellable");
    }
  });

  it("cancelled + paid throws order_not_payable", () => {
    try {
      transition("cancelled", "paid");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe("order_not_payable");
    }
  });

  it("every pair not in the table is illegal", () => {
    const legal = new Set(LEGAL.map(([f, e]) => `${f}:${e}`));
    for (const from of ORDER_STATUSES) {
      for (const event of ORDER_EVENTS) {
        if (legal.has(`${from}:${event}`)) continue;
        expect(canTransition(from, event), `${from}:${event}`).toBe(false);
        expect(() => transition(from, event), `${from}:${event}`).toThrow(AppError);
      }
    }
  });

  it("a refunded order cannot transition", () => {
    for (const event of ORDER_EVENTS) expect(canTransition("refunded", event)).toBe(false);
  });
});

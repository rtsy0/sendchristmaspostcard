import { hasDb } from "@/server/test-support/env";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import sharp from "sharp";
import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db/client";
import { idempotencyKeys, orders, uploads } from "@/server/db/schema";
import { createModerator } from "@/server/moderation";
import type { FulfilmentProvider } from "@/server/contracts";
import type { OrderPayments } from "@/server/payments/stripe";
import { createMemoryBlobStore } from "@/server/storage/blob";
import { createOrderService } from "./service";

const input = {
  mode: "test",
  card: { front: { type: "design", designId: "gilded-greeting" }, message: "A private Christmas message" },
  recipients: ["Ada Lovelace", "Edsger Dijkstra"].map((name) => ({
    address: { name, line1: "1 Example Lane", postalCode: "10115", city: "Berlin", country: "DE" },
  })),
};

const refs: string[] = [];
const keys: string[] = [];
const uploadIds: string[] = [];
const WEBHOOK_SECRET = "whsec_task6_fixture";

function setup() {
  vi.stubEnv("IP_HASH_SALT", "order-test-only");
  vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
  vi.stubEnv("STRIPE_TEST_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("LIVE_MODE_ENABLED", "false");
  const idempotencyKey = randomUUID();
  keys.push(idempotencyKey);
  const ctx = { ip: "127.0.0.1", surface: "rest", idempotencyKey } as const;
  const payments = {
    createCheckout: vi.fn(async () => ({
      id: `cs_test_${randomUUID()}`, url: "https://checkout.stripe.com/c/pay/cs_test_example", expiresAt: new Date(Date.now() + 3_600_000),
    })),
    readCheckout: vi.fn<OrderPayments["readCheckout"]>().mockResolvedValue({ status: "open" }),
    readChargeRefund: vi.fn().mockResolvedValue({ full: false, amount: 0 }),
    expireCheckout: vi.fn(),
    refund: vi.fn(),
  };
  const provider: FulfilmentProvider = {
    name: "mock",
    submit: vi.fn<FulfilmentProvider["submit"]>(async ({ items }) => items.map(({ recipientIndex }) => ({
      recipientIndex, providerOrderId: `mock_${recipientIndex}`, status: "submitted",
    }))),
    status: vi.fn(),
    cancel: vi.fn(),
  };
  const storage = createMemoryBlobStore();
  const clock = { offset: 0 };
  const service = createOrderService({
    payments, storage, moderation: createModerator(), provider: () => provider, now: () => new Date(Date.now() + clock.offset),
  });
  function sign(event: object) {
    const body = JSON.stringify(event);
    const signature = new Stripe("sk_test_fixture").webhooks.generateTestHeaderString({ payload: body, secret: WEBHOOK_SECRET });
    return { body, signature };
  }
  function signPaid(ref: string, id: string, type = "checkout.session.completed") {
    return sign({
      type, livemode: false, data: { object: {
        id, object: "checkout.session", client_reference_id: ref, metadata: { ref, mode: "test" },
        payment_status: "paid", payment_intent: "pi_signed_fixture", currency: "eur", amount_total: 650,
      } },
    });
  }
  function signRefund(ref: string) {
    return sign({ livemode: false, type: "charge.refunded", data: { object: {
      metadata: { ref }, payment_intent: "pi_signed_fixture", refunded: true, amount_refunded: 650,
    } } });
  }
  return { service, ctx, payments, provider, signPaid, signRefund, storage, clock };
}

function paidCheckout(ref: string, id: string, mode = "test") {
  return {
    id, status: "complete", client_reference_id: ref, metadata: { ref, mode },
    payment_status: "paid", payment_intent: "pi_signed_fixture", currency: "eur", amount_total: 650,
  } as const;
}

describe.skipIf(!hasDb)("orders with Postgres and sandbox payments", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    if (refs.length) await db.delete(orders).where(inArray(orders.ref, refs.splice(0)));
    if (keys.length) await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.key, keys.splice(0)));
    if (uploadIds.length) await db.delete(uploads).where(inArray(uploads.id, uploadIds.splice(0)));
  });

  it("prepares priced previews, replays a retry and keeps personal text out of status", async () => {
    const { service, ctx } = setup();
    const prepared = await service.prepareOrder(input, ctx);
    refs.push(prepared.order.ref);
    expect(prepared.order).toMatchObject({ status: "awaiting_payment", total: { amount: 650, currency: "EUR" } });
    expect(prepared.payment.checkoutUrl).toContain("https://checkout.stripe.com/");
    expect(prepared.previews.backs).toHaveLength(2);
    expect(await service.prepareOrder(input, ctx)).toEqual(prepared);
    const status = JSON.stringify(await service.getOrderView(prepared.order.ref));
    expect(status).not.toMatch(/Ada Lovelace|Edsger Dijkstra|Example Lane|private Christmas message/);
  });

  it("reuses an open checkout and creates a new one only after expiry", async () => {
    const { service, ctx, payments } = setup();
    const prepared = await service.prepareOrder(input, ctx);
    refs.push(prepared.order.ref);
    await expect(service.createCheckout(prepared.order.ref, ctx)).resolves.toMatchObject({ checkoutUrl: prepared.payment.checkoutUrl });
    expect(payments.createCheckout).toHaveBeenCalledTimes(1);
    payments.readCheckout.mockResolvedValueOnce({ status: "expired" });
    await service.createCheckout(prepared.order.ref, ctx);
    expect(payments.createCheckout).toHaveBeenCalledTimes(2);
  });

  it("rejects a second concurrent checkout creation while a refresh is in flight", async () => {
    const { service, ctx, payments } = setup();
    const prepared = await service.prepareOrder(input, ctx);
    refs.push(prepared.order.ref);
    payments.readCheckout.mockResolvedValueOnce({ status: "expired" });
    const entered = Promise.withResolvers<void>();
    const proceed = Promise.withResolvers<void>();
    payments.createCheckout.mockImplementationOnce(async () => {
      entered.resolve();
      await proceed.promise;
      return { id: "cs_test_refreshed", url: "https://checkout.stripe.com/c/pay/cs_test_refreshed", expiresAt: new Date(Date.now() + 3600000) };
    });
    const refresh = service.createCheckout(prepared.order.ref, ctx);
    await Promise.race([entered.promise, refresh]);
    try {
      await expect(service.createCheckout(prepared.order.ref, ctx)).rejects.toMatchObject({ code: "idempotency_conflict" });
    } finally {
      proceed.resolve();
      await refresh;
    }
    expect(payments.createCheckout).toHaveBeenCalledTimes(2);
  });

  it("fulfils recipients once when the signed payment event is replayed", async () => {
    const { service, ctx, payments, provider, signPaid } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    const { body, signature } = signPaid(order.ref, id, "checkout.session.async_payment_succeeded");
    await service.handleStripeEvent("test", body, signature);
    await service.handleStripeEvent("test", body, signature);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "submitted" });
    expect(provider.submit).toHaveBeenCalledTimes(2);
    await expect(service.createCheckout(order.ref, ctx)).rejects.toMatchObject({ code: "order_not_payable" });
  });

  it("remembers a refund webhook received before its payment webhook", async () => {
    const { service, ctx, payments, provider, signPaid, signRefund } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    const refund = signRefund(order.ref);
    await service.handleStripeEvent("test", refund.body, refund.signature);
    const payment = signPaid(order.ref, id);
    await service.handleStripeEvent("test", payment.body, payment.signature);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "refunded" });
    expect(provider.submit).not.toHaveBeenCalled();
  });

  it.each(["when applying payment", "before dispatch"])("checks the latest Stripe charge for refunds %s", async (when) => {
    const { service, ctx, payments, provider, signPaid } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    if (when === "before dispatch") payments.readChargeRefund.mockResolvedValueOnce({ full: false, amount: 0 });
    payments.readChargeRefund.mockResolvedValue({ full: true, amount: 650 });
    const payment = signPaid(order.ref, id);
    await service.handleStripeEvent("test", payment.body, payment.signature);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "refunded" });
    expect(provider.submit).not.toHaveBeenCalled();
  });

  it("refunds a late payment without submitting a cancelled order", async () => {
    const { service, ctx, payments, provider, signPaid } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    await expect(service.cancelOrder(order.ref, ctx)).resolves.toMatchObject({ status: "cancelled" });
    const { id } = await payments.createCheckout.mock.results[0].value;
    const { body, signature } = signPaid(order.ref, id, "checkout.session.async_payment_succeeded");
    await service.handleStripeEvent("test", body, signature);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "refunded" });
    expect(provider.submit).not.toHaveBeenCalled();
    expect(payments.refund).toHaveBeenCalledTimes(1);
  });

  it("serves prepared preview capabilities only until their expiry", async () => {
    const { service, ctx, clock } = setup();
    const prepared = await service.prepareOrder(input, ctx);
    refs.push(prepared.order.ref);
    const id = new URL(prepared.previews.backs[0]).pathname.split("/").at(-1)!;
    expect(await service.getPreview(id)).toMatchObject({ contentType: "image/png" });
    clock.offset = 73 * 60 * 60 * 1000;
    await expect(service.getPreview(id)).resolves.toBeNull();
  });

  it("holds a paid photo for review and refunds it if the administrator rejects it", async () => {
    const { service, ctx, payments, provider, signPaid, storage } = setup();
    const id = `up_${randomUUID().replaceAll("-", "")}`;
    uploadIds.push(id);
    const blobKey = `test/upload/${id}.jpg`;
    const bytes = await sharp({ create: { width: 400, height: 320, channels: 3, background: "#456721" } }).jpeg().toBuffer();
    await storage.putPrivate(blobKey, bytes, "image/jpeg");
    await db.insert(uploads).values({ id, mode: "test", blobKey, width: 400, height: 320, sha256: "fixture", expiresAt: new Date(Date.now() + 3600000) });
    const prepared = await service.prepareOrder({ ...input, card: { ...input.card, front: { type: "photo", uploadId: id } } }, ctx);
    refs.push(prepared.order.ref);
    const session = await payments.createCheckout.mock.results[0].value;
    const { body, signature } = signPaid(prepared.order.ref, session.id);
    await service.handleStripeEvent("test", body, signature);
    expect(await service.getOrderView(prepared.order.ref)).toMatchObject({ status: "held_for_review" });
    expect(provider.submit).not.toHaveBeenCalled();
    await expect(service.adminDecide(prepared.order.ref, "reject")).resolves.toMatchObject({ status: "refunded" });
    expect(payments.refund).toHaveBeenCalledTimes(1);
  });

  it("rejects live preparation when live mode is disabled", async () => {
    const { service, ctx } = setup();
    await expect(service.prepareOrder({ ...input, mode: "live" }, ctx)).rejects.toMatchObject({ code: "live_mode_unavailable" });
  });

  it("reconciles an unexpired paid Checkout during the sweep without a webhook", async () => {
    const { service, ctx, clock, payments, provider } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    payments.readCheckout.mockResolvedValue(paidCheckout(order.ref, id));
    clock.offset = 11 * 60_000;
    await service.sweep();
    expect(provider.submit).toHaveBeenCalledTimes(2);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "submitted" });
  });

  it("limits status reads to one Checkout lookup per order per 30 seconds", async () => {
    const { service, ctx, clock, payments, provider } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "awaiting_payment" });
    payments.readCheckout.mockResolvedValue(paidCheckout(order.ref, id));
    expect((await service.getOrderReview(order.ref)).order.status).toBe("awaiting_payment");
    expect(payments.readCheckout).toHaveBeenCalledTimes(1);
    clock.offset = 31_000;
    expect((await service.getOrderReview(order.ref)).order.status).toBe("submitted");
    expect(provider.submit).toHaveBeenCalledTimes(2);
  });

  it("records an existing live payment during shutdown and leaves it unsubmitted", async () => {
    const { service, ctx, payments, provider } = setup();
    vi.stubEnv("LIVE_MODE_ENABLED", "true");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_fixture");
    vi.stubEnv("PRINTONE_LIVE_API_KEY", "fixture");
    const { order } = await service.prepareOrder({ ...input, mode: "live" }, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    payments.readCheckout.mockResolvedValue(paidCheckout(order.ref, id, "live"));
    vi.stubEnv("LIVE_MODE_ENABLED", "false");
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "paid" });
    expect(provider.submit).not.toHaveBeenCalled();
    await expect(service.cancelOrder(order.ref, ctx)).resolves.toMatchObject({ status: "refunded" });
    expect(payments.refund).toHaveBeenCalledTimes(1);
  });

  it("expires an unpaid order on the retention sweep", async () => {
    const { service, ctx, clock, payments } = setup();
    const prepared = await service.prepareOrder(input, ctx);
    refs.push(prepared.order.ref);
    clock.offset = 73 * 60 * 60 * 1000;
    await service.sweep(new Date(Date.now() + clock.offset));
    expect(await service.getOrderView(prepared.order.ref)).toMatchObject({ status: "expired", frontPreviewUrl: null, checkoutUrl: null });
    expect(payments.expireCheckout).toHaveBeenCalled();
  });
});

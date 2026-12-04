import { hasDb } from "@/server/test-support/env";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@/lib/site";
import { db } from "@/server/db/client";
import { Challenge, Credential, Receipt } from "mppx";
import { mppPaymentKey } from "@/core/mpp";
import { idempotencyKeys, orderEvents, orders, recipients, uploads } from "@/server/db/schema";
import { createModerator, createOpenAIModerator } from "@/server/moderation";
import type { FulfilmentOrder, FulfilmentProvider, ProviderItemStatus } from "@/server/contracts";
import { SharedTokenChargeError, type OrderPayments } from "@/server/payments/stripe";
import { createMemoryBlobStore } from "@/server/storage/blob";
import { readOrder } from "./repo";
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
const STRIPE_CHECKOUT = "https://checkout.stripe.com/c/pay/cs_test_example#fixture-fragment";

function setup(moderation = createModerator()) {
  vi.stubEnv("IP_HASH_SALT", "order-test-only");
  vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
  vi.stubEnv("STRIPE_TEST_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("LIVE_MODE_ENABLED", "false");
  const idempotencyKey = randomUUID();
  keys.push(idempotencyKey);
  const ctx = { ip: "127.0.0.1", surface: "rest", idempotencyKey } as const;
  let refunded = 0;
  const payments = {
    createCheckout: vi.fn(async () => ({
      id: `cs_test_${randomUUID()}`, url: STRIPE_CHECKOUT, expiresAt: new Date(Date.now() + 3_600_000),
    })),
    readCheckout: vi.fn<OrderPayments["readCheckout"]>().mockResolvedValue({ status: "open" }),
    readChargeRefund: vi.fn<OrderPayments["readChargeRefund"]>().mockImplementation(async () => ({
      full: refunded === 650, amount: refunded, balance: 650 - refunded,
    })),
    findRefund: vi.fn<OrderPayments["findRefund"]>().mockResolvedValue(null),
    expireCheckout: vi.fn(),
    refund: vi.fn<OrderPayments["refund"]>().mockImplementation(async (_mode, _intent, _key, amount) => { refunded += amount ?? (650 - refunded); }),
    chargeSharedToken: vi.fn<OrderPayments["chargeSharedToken"]>().mockImplementation(async (_mode, charge) => ({
      id: "pi_mpp_fixture", status: "succeeded", amount: charge.amount, currency: charge.currency, replayed: false,
    })),
    calculateSharedTokenTax: vi.fn<OrderPayments["calculateSharedTokenTax"]>().mockResolvedValue("taxcalc_fixture"),
    findMppPayment: vi.fn<OrderPayments["findMppPayment"]>().mockResolvedValue(null),
  };
  const dispatch = vi.fn();
  const provider = {
    name: "mock" as const,
    tracksDispatch: true as const,
    submit: vi.fn(async ({ items }: FulfilmentOrder, beforeDispatch?: (index: number) => Promise<void>): Promise<ProviderItemStatus[]> => {
      await beforeDispatch?.(items[0].recipientIndex);
      dispatch();
      return items.map(({ recipientIndex }) => ({ recipientIndex, providerOrderId: `mock_${recipientIndex}`, status: "submitted" }));
    }),
    status: vi.fn<FulfilmentProvider["status"]>().mockResolvedValue({ status: "submitted" }),
    cancel: vi.fn<FulfilmentProvider["cancel"]>(),
    lookupSubmission: vi.fn(),
  };
  const storage = createMemoryBlobStore();
  const clock = { offset: 0 };
  const deferred: (() => Promise<void>)[] = [];
  const service = createOrderService({
    payments, storage, moderation, provider: () => provider, deferReconciliation: (task: () => Promise<void>) => deferred.push(task), now: () => new Date(Date.now() + clock.offset),
  });
  function sign(event: object) {
    const body = JSON.stringify(event);
    const signature = new Stripe("sk_test_fixture").webhooks.generateTestHeaderString({ payload: body, secret: WEBHOOK_SECRET });
    return { body, signature };
  }
  function signPaid(ref: string, id: string, type = "checkout.session.completed", extra: object = {}) {
    return sign({
      type, livemode: false, data: { object: {
        id, object: "checkout.session", client_reference_id: ref, metadata: { ref, mode: "test" },
        payment_status: "paid", payment_intent: "pi_signed_fixture", currency: "eur", amount_total: 650, ...extra,
      } },
    });
  }
  function signRefund(ref: string) {
    return sign({ livemode: false, type: "charge.refunded", data: { object: {
      metadata: { ref }, payment_intent: "pi_signed_fixture", refunded: true, amount_refunded: 650,
    } } });
  }
  const runDeferred = async () => { for (const task of deferred.splice(0)) await task(); };
  return { runDeferred, service, ctx, payments, provider, dispatch, signPaid, signRefund, storage, clock };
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
    expect(new URL(prepared.payment.checkoutUrl).origin).toBe(new URL(SITE_URL).origin);
    expect(new URL(prepared.payment.checkoutUrl).pathname).toMatch(/^\/checkout\/cs_test_[a-z0-9-]+$/);
    expect(prepared.payment.checkoutUrl).not.toContain(prepared.order.ref);
    expect(prepared.order.checkoutUrl).toBe(prepared.payment.checkoutUrl);
    expect(prepared.previews.backs).toHaveLength(2);
    expect(await service.prepareOrder(input, ctx)).toEqual(prepared);
    const sessionId = new URL(prepared.payment.checkoutUrl).pathname.split("/").at(-1);
    const legacy = `https://checkout.stripe.com/c/pay/${sessionId}#fixture-fragment`;
    await db.update(idempotencyKeys).set({ response: {
      ...prepared, order: { ...prepared.order, checkoutUrl: legacy }, payment: { ...prepared.payment, checkoutUrl: legacy },
    } }).where(eq(idempotencyKeys.key, ctx.idempotencyKey));
    expect(await service.prepareOrder(input, ctx)).toEqual(prepared);
    const status = JSON.stringify(await service.getOrderView(prepared.order.ref));
    expect(status).not.toMatch(/Ada Lovelace|Edsger Dijkstra|Example Lane|private Christmas message/);
  });

  it.each([
    [["US", "US"], "USD", 698],
    [["GB"], "GBP", 299],
    [["US", "GB"], "EUR", 674],
    [["PL"], "EUR", 325],
  ] as const)("prepares cards to %j in %s whatever currency the input names", async (countries, currency, total) => {
    const { service, ctx, payments } = setup();
    const prepared = await service.prepareOrder({
      ...input, currency: "PLN",
      recipients: countries.map((country) => ({ address: { name: "Grace Hopper", line1: "1 Example Lane", postalCode: "10001", city: "Springfield", state: "NY", country } })),
    }, ctx);
    refs.push(prepared.order.ref);
    expect(prepared.order.total).toMatchObject({ amount: total, currency });
    expect(prepared.quote.total).toMatchObject({ amount: total, currency });
    expect(prepared.quote.lines.every(({ unitPrice }) => unitPrice.currency === currency)).toBe(true);
    const [row] = await db.select({ currency: orders.currency, totalAmount: orders.totalAmount }).from(orders).where(eq(orders.ref, prepared.order.ref));
    expect(row).toEqual({ currency, totalAmount: total });
    expect(payments.createCheckout).toHaveBeenCalledWith("test", expect.objectContaining({
      quote: expect.objectContaining({ total: expect.objectContaining({ amount: total, currency }) }),
    }), expect.anything());
  });

  it("resolves a current checkout link without returning order details", async () => {
    const { service, ctx, clock, payments } = setup();
    const prepared = await service.prepareOrder(input, ctx);
    refs.push(prepared.order.ref);
    const token = new URL(prepared.payment.checkoutUrl).pathname.split("/").at(-1)!;
    await expect(service.getCheckoutLink(token)).resolves.toEqual({ kind: "redirect", url: STRIPE_CHECKOUT });
    await expect(service.getCheckoutLink(prepared.order.ref)).resolves.toEqual({ kind: "missing" });
    await expect(service.getCheckoutLink("cs_test_missing")).resolves.toEqual({ kind: "missing" });
    payments.readCheckout.mockResolvedValueOnce({ status: "complete" });
    await expect(service.getCheckoutLink(token)).resolves.toEqual({ kind: "unavailable" });
    clock.offset = 3_601_000;
    await expect(service.getCheckoutLink(token)).resolves.toEqual({ kind: "unavailable" });
  });

  it.each(["line1", "line2", "city", "state", "postalCode"])("applies the local blocklist to address %s", async (field) => {
    const { service, ctx } = setup();
    const suspect = { ...input.recipients[0].address, [field]: "watch your back" };
    await expect(service.prepareOrder({ ...input, recipients: [{ address: suspect }] }, ctx))
      .rejects.toMatchObject({ code: "content_rejected" });
  });

  it.each([
    ["line1", "1 Example Road\nSuite 2"], ["line2", "Suite\t2"], ["name", "Private\u0000recipient"],
    ["city", "New\u2028Town"], ["state", "Coast\u0085Region"], ["country", "DE\r"],
  ])("rejects control characters or newlines in address %s", async (field, value) => {
    const { service, ctx } = setup();
    const multiline = { ...input.recipients[0].address, [field]: value };
    await expect(service.prepareOrder({ ...input, recipients: [{ address: multiline }] }, ctx))
      .rejects.toMatchObject({ code: "validation_failed", message: "Address fields must be a single line without control characters.",
        opts: { field: `recipients.0.address.${field}` } });
  });

  it("sends only messages and the from line to OpenAI moderation", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ results: [{ flagged: false, categories: {} }] }));
    const { service, ctx } = setup(createModerator({ openai: createOpenAIModerator({ apiKey: "fixture", fetch }) }));
    const from = "Your friends";
    const override = "Season's greetings";
    const prepared = await service.prepareOrder({ ...input, card: { ...input.card, from }, recipients: [
      { address: input.recipients[0].address, message: override }, input.recipients[1],
    ] }, ctx);
    refs.push(prepared.order.ref);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).input).toEqual([
      { type: "text", text: input.card.message }, { type: "text", text: from }, { type: "text", text: override },
    ]);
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

  it("accepts a payment made in the payer's own currency through Adaptive Pricing", async () => {
    const { service, ctx, payments, provider, signPaid } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    // Stripe keeps the session in the integration currency and reports the converted amount separately.
    const { body, signature } = signPaid(order.ref, id, "checkout.session.completed", {
      presentment_details: { presentment_amount: 3008, presentment_currency: "pln" },
    });
    await service.handleStripeEvent("test", body, signature);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "submitted", total: { amount: 650, currency: "EUR" } });
    expect(provider.submit).toHaveBeenCalled();
    expect(payments.refund).not.toHaveBeenCalled();
  });

  it("rejects a message that fits the Netherlands but not Germany for the German recipient only", async () => {
    const { service, ctx } = setup();
    const nl = { address: { ...input.recipients[0].address, postalCode: "1012 AB", city: "Amsterdam", country: "NL" } };
    const message = "W".repeat(350);
    await expect(service.prepareOrder({ ...input, card: { ...input.card, message }, recipients: [nl, input.recipients[1]] }, ctx))
      .rejects.toMatchObject({
        code: "message_too_long", message: "This message does not fit on the card for recipient 1 (Germany).",
        opts: { field: "card.message", hint: expect.stringMatching(/^Cards to Germany have less room for the message: shorten it to fit \(it needs \d+ lines, \d+ fit\), or give recipients\.1 its own shorter message\.$/) },
      });
    const own = await service.prepareOrder({ ...input, card: { ...input.card, message }, recipients: [nl, { ...input.recipients[1], message: "Frohe Weihnachten!" }] }, ctx);
    refs.push(own.order.ref);
    expect(own.previews.backs).toHaveLength(2);
  });

  it("prints German backs at the Deutsche Post geometry and renders the shared front once", async () => {
    const { service, ctx, payments, provider, signPaid } = setup();
    const nl = { address: { ...input.recipients[0].address, postalCode: "1012 AB", city: "Amsterdam", country: "NL" } };
    const { order } = await service.prepareOrder({ ...input, recipients: [nl, input.recipients[1]] }, ctx);
    refs.push(order.ref);
    const stored = await readOrder(order.ref);
    expect(stored?.recipients.map(({ printProfile }) => printProfile)).toEqual(["printone_a6", "printone_a6_de"]);
    const { id } = await payments.createCheckout.mock.results[0].value;
    const { body, signature } = signPaid(order.ref, id);
    await service.handleStripeEvent("test", body, signature);
    expect(provider.submit.mock.calls.map(([o]) => o.printProfile)).toEqual(["printone_a6", "printone_a6_de"]);
    const [nlItem, deItem] = provider.submit.mock.calls.map(([o]) => o.items[0]);
    expect(deItem.frontKey).toBe(nlItem.frontKey);
    expect(deItem.backKey).not.toBe(nlItem.backKey);
    expect(Object.keys((await readOrder(order.ref))!.profileFrontKeys)).toEqual(["printone_a6"]);
  });

  it("reads a stored order in the retired square format and refunds its cards instead of printing them", async () => {
    const { service, ctx, payments, provider, signPaid } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const stored = (await readOrder(order.ref))!;
    await db.update(orders).set({ card: { ...stored.card, format: "square" } }).where(eq(orders.ref, order.ref));
    expect((await readOrder(order.ref))?.card.format).toBe("square");
    await expect(service.getOrderView(order.ref)).resolves.toMatchObject({ ref: order.ref });
    const { id } = await payments.createCheckout.mock.results[0].value;
    const { body, signature } = signPaid(order.ref, id);
    await service.handleStripeEvent("test", body, signature);
    expect(provider.submit).not.toHaveBeenCalled();
    expect(payments.refund).toHaveBeenCalled();
    expect((await readOrder(order.ref))?.recipients.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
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
    const { service, ctx, payments, dispatch, signPaid } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    if (when === "before dispatch") payments.readChargeRefund.mockResolvedValueOnce({ full: false, amount: 0, balance: 650 });
    payments.readChargeRefund.mockResolvedValue({ full: true, amount: 650, balance: 0 });
    const payment = signPaid(order.ref, id);
    await service.handleStripeEvent("test", payment.body, payment.signature);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "refunded" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("records a refund while payment verification is still holding the order lease", async () => {
    const { service, ctx, payments, dispatch, signPaid, signRefund } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    const entered = Promise.withResolvers<void>();
    const verified = Promise.withResolvers<Awaited<ReturnType<OrderPayments["readChargeRefund"]>>>();
    payments.readChargeRefund.mockImplementationOnce(async () => {
      entered.resolve();
      return verified.promise;
    });
    const payment = signPaid(order.ref, id);
    const processing = service.handleStripeEvent("test", payment.body, payment.signature);
    await Promise.race([entered.promise, processing]);
    try {
      const refund = signRefund(order.ref);
      await service.handleStripeEvent("test", refund.body, refund.signature);
    } finally {
      verified.resolve({ amount: 0, full: false, balance: 650 });
      await processing;
    }
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "refunded" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("blocks provider creation when a refund is recorded just before writing the dispatch marker", async () => {
    const fixture = setup();
    const dbFetch = globalThis.fetch;
    let interrupted = false;
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (!interrupted && typeof init?.body === "string" && JSON.parse(init.body).query?.includes('"submit_dispatched_at" =')) {
        interrupted = true;
        const { body, signature } = fixture.signRefund(refs.at(-1)!);
        await expect(fixture.service.handleStripeEvent("test", body, signature)).rejects.toMatchObject({ code: "idempotency_conflict" });
      }
      return dbFetch(input, init);
    });
    let ref: string;
    try { ref = await pay(fixture); }
    finally { fetch.mockRestore(); }
    expect(interrupted).toBe(true);
    expect(fixture.dispatch).not.toHaveBeenCalled();
    expect(await fixture.service.getOrderView(ref)).toMatchObject({ status: "refunded" });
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

  it("warns when a frame is named without fit \"frame\", since photo fronts now default to a plain photo", async () => {
    const { service, ctx, storage } = setup();
    const id = `up_${randomUUID().replaceAll("-", "")}`;
    uploadIds.push(id);
    const blobKey = `test/upload/${id}.jpg`;
    await storage.putPrivate(blobKey, await sharp({ create: { width: 400, height: 320, channels: 3, background: "#456721" } }).jpeg().toBuffer(), "image/jpeg");
    await db.insert(uploads).values({ id, mode: "test", blobKey, width: 400, height: 320, sha256: "fixture", expiresAt: new Date(Date.now() + 3600000) });
    const prepare = async (front: Record<string, unknown>) => {
      const idempotencyKey = randomUUID();
      keys.push(idempotencyKey);
      const prepared = await service.prepareOrder({ ...input, card: { ...input.card, front: { type: "photo", uploadId: id, ...front } } }, { ...ctx, idempotencyKey });
      refs.push(prepared.order.ref);
      return prepared.warnings;
    };
    const ignored = expect.stringMatching(/frameDesignId is ignored.*fit.*"frame"/);
    expect(await prepare({ frameDesignId: "frame-lights" })).toContainEqual(ignored);
    expect(await prepare({ fit: "frame", frameDesignId: "frame-lights" })).not.toContainEqual(ignored);
    expect(await prepare({})).not.toContainEqual(ignored);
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

  it("refunds a reconciled Checkout whose amount disagrees with the stored order", async () => {
    const { service, ctx, payments, dispatch, runDeferred } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    const session = { ...paidCheckout(order.ref, id), amount_total: 649 };
    payments.readCheckout.mockResolvedValue(session);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "awaiting_payment" });
    await runDeferred();
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "refunded" });
    expect(payments.refund).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("returns persisted status before background reconciliation and throttles lookups for 30 seconds", async () => {
    const { service, ctx, clock, payments, provider, runDeferred } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "awaiting_payment" });
    expect(payments.readCheckout).not.toHaveBeenCalled();
    await runDeferred();
    payments.readCheckout.mockResolvedValue(paidCheckout(order.ref, id));
    expect((await service.getOrderReview(order.ref)).order.status).toBe("awaiting_payment");
    await runDeferred();
    expect(payments.readCheckout).toHaveBeenCalledTimes(1);
    clock.offset = 31_000;
    expect((await service.getOrderReview(order.ref)).order.status).toBe("awaiting_payment");
    expect(provider.submit).not.toHaveBeenCalled();
    await runDeferred();
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "submitted" });
    expect(provider.submit).toHaveBeenCalledTimes(2);
  });

  it("cancels right after a status read while the background Checkout reconcile still holds the order", async () => {
    const { service, ctx, payments, runDeferred } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    let finishLookup!: () => void;
    const lookupStarted = new Promise<void>((started) => {
      payments.readCheckout.mockImplementationOnce(() => {
        started();
        return new Promise((resolve) => { finishLookup = () => resolve({ status: "open" }); });
      });
    });
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "awaiting_payment" });
    const reconcile = runDeferred();
    await lookupStarted;
    const cancelled = service.cancelOrder(order.ref, ctx);
    setTimeout(() => finishLookup(), 150);
    await expect(cancelled).resolves.toMatchObject({ status: "cancelled" });
    await reconcile;
    expect(payments.expireCheckout).toHaveBeenCalledTimes(1);
  });

  it("still reports a busy order when another operation keeps holding it past the short wait", async () => {
    const { service, ctx, payments, runDeferred } = setup();
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    let finishLookup!: () => void;
    const lookupStarted = new Promise<void>((started) => {
      payments.readCheckout.mockImplementationOnce(() => {
        started();
        return new Promise((resolve) => { finishLookup = () => resolve({ status: "open" }); });
      });
    });
    await service.getOrderView(order.ref);
    const reconcile = runDeferred();
    await lookupStarted;
    await expect(service.cancelOrder(order.ref, ctx)).rejects.toMatchObject({ code: "idempotency_conflict", opts: { status: 409, retryable: true } });
    finishLookup();
    await reconcile;
    expect(payments.expireCheckout).not.toHaveBeenCalled();
  });

  it("records an existing live payment during shutdown and leaves it unsubmitted", async () => {
    const { service, ctx, payments, provider, runDeferred } = setup();
    vi.stubEnv("LIVE_MODE_ENABLED", "true");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_fixture");
    vi.stubEnv("PRINTONE_LIVE_API_KEY", "fixture");
    const { order } = await service.prepareOrder({ ...input, mode: "live" }, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    payments.readCheckout.mockResolvedValue(paidCheckout(order.ref, id, "live"));
    vi.stubEnv("LIVE_MODE_ENABLED", "false");
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "awaiting_payment" });
    await runDeferred();
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "paid" });
    expect(provider.submit).not.toHaveBeenCalled();
    await expect(service.cancelOrder(order.ref, ctx)).resolves.toMatchObject({ status: "refunded" });
    expect(payments.refund).toHaveBeenCalledTimes(1);
  });

  it("expires even a newly opened live Checkout when ordering is disabled", async () => {
    const { service, ctx, payments } = setup();
    vi.stubEnv("LIVE_MODE_ENABLED", "true");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_fixture");
    vi.stubEnv("PRINTONE_LIVE_API_KEY", "fixture");
    const { order } = await service.prepareOrder({ ...input, mode: "live" }, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    vi.stubEnv("LIVE_MODE_ENABLED", "false");
    await service.sweep();
    expect(payments.expireCheckout).toHaveBeenCalledWith("live", id);
    expect(await service.getOrderView(order.ref)).toMatchObject({ status: "awaiting_payment", checkoutUrl: null });
  });

  async function pay(fixture: ReturnType<typeof setup>) {
    const { service, ctx, payments, signPaid } = fixture;
    const { order } = await service.prepareOrder(input, ctx);
    refs.push(order.ref);
    const { id } = await payments.createCheckout.mock.results[0].value;
    const { body, signature } = signPaid(order.ref, id);
    // An interrupted webhook is retried by Stripe and the sweep.
    await service.handleStripeEvent("test", body, signature).catch(() => undefined);
    return order.ref;
  }

  it("polls a persisted provider receipt whose status is still pending", async () => {
    const fixture = setup();
    const ref = await pay(fixture);
    const order = (await readOrder(ref))!;
    await db.update(orders).set({ status: "paid" }).where(eq(orders.id, order.id));
    await db.update(recipients).set({ status: "pending" }).where(and(eq(recipients.orderId, order.id), eq(recipients.index, 0)));
    fixture.clock.offset = 11 * 60_000;
    await fixture.service.sweep();
    expect(fixture.provider.status).toHaveBeenCalledWith("mock_0");
    expect(await fixture.service.getOrderView(ref)).toMatchObject({ status: "submitted" });
    expect(fixture.dispatch).toHaveBeenCalledTimes(2);
  });

  it("returns only the verified balance when an external partial refund leaves every card unsent", async () => {
    const fixture = setup();
    fixture.payments.readChargeRefund.mockResolvedValue({ full: false, amount: 125, balance: 525 });
    fixture.payments.refund.mockImplementation(async (_mode, _intent, _key, amount) => {
      if (amount !== 525) throw new Error("Refund exceeds the remaining balance");
    });
    const ref = await pay(fixture);
    expect(fixture.dispatch).not.toHaveBeenCalled();
    await expect(fixture.service.cancelOrder(ref, fixture.ctx)).resolves.toMatchObject({ status: "refunded" });
    expect(fixture.payments.refund).toHaveBeenCalledExactlyOnceWith(
      "test", "pi_signed_fixture", expect.any(String), 525,
    );
  });

  it("starts paid dispatch while a Checkout lookup is still outstanding", async () => {
    const fixture = setup();
    fixture.provider.submit.mockRejectedValueOnce(new Error("artwork interrupted"));
    const ref = await pay(fixture);
    const waiting = await fixture.service.prepareOrder(input, { ...fixture.ctx, idempotencyKey: undefined });
    refs.push(waiting.order.ref);
    let releaseCheckout!: () => void;
    const checkoutGate = new Promise<void>((resolve) => { releaseCheckout = resolve; });
    fixture.payments.readCheckout.mockImplementationOnce(async () => {
      await checkoutGate;
      return { status: "open" };
    });
    let releaseDispatch!: () => void;
    const dispatched = new Promise<boolean>((resolve) => { releaseDispatch = () => resolve(true); });
    fixture.dispatch.mockImplementationOnce(releaseDispatch);
    fixture.clock.offset = 16 * 60_000;
    const sweep = fixture.service.sweep();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const stalled = new Promise<boolean>((resolve) => { timeout = setTimeout(() => resolve(false), 6_000); });
      expect(await Promise.race([dispatched, stalled])).toBe(true);
    } finally {
      clearTimeout(timeout);
      releaseCheckout();
      await sweep;
    }
    expect(await fixture.service.getOrderView(ref)).toMatchObject({ status: "submitted" });
  });

  it("redacts failed orders after the retention window despite a sweep on the prior day", async () => {
    const fixture = setup();
    const ref = await pay(fixture);
    const order = (await readOrder(ref))!;
    const day = 24 * 60 * 60_000;
    const failedAt = new Date(Date.now() - 59 * day);
    await db.update(orders).set({ status: "failed", updatedAt: failedAt, terminalAt: failedAt }).where(eq(orders.id, order.id));
    await db.update(recipients).set({ status: "failed" }).where(eq(recipients.orderId, order.id));
    await fixture.service.sweep();
    expect(fixture.storage.size()).toBeGreaterThan(0);
    fixture.clock.offset = 2 * day;
    await fixture.service.sweep();
    expect(fixture.storage.size()).toBe(0);
  });

  it("backs off a pre-dispatch failure and retries it in the safe window", async () => {
    const fixture = setup();
    fixture.provider.submit.mockRejectedValueOnce(new Error("artwork upload interrupted"));
    const ref = await pay(fixture);
    fixture.clock.offset = 11 * 60_000;
    await fixture.service.sweep();
    expect((await fixture.service.getOrderView(ref)).recipients.map(({ status }) => status)).toEqual(["pending", "submitted"]);
    fixture.clock.offset = 16 * 60_000;
    await fixture.service.sweep();
    expect(await fixture.service.getOrderView(ref)).toMatchObject({ status: "submitted" });
    expect(fixture.payments.refund).not.toHaveBeenCalled();
  });

  it("refunds a confirmed unsent recipient when the sweep is outside the retry window", async () => {
    const fixture = setup();
    fixture.provider.submit.mockRejectedValueOnce(new Error("template lookup interrupted"));
    const ref = await pay(fixture);
    fixture.clock.offset = 24 * 60 * 60_000;
    await fixture.service.sweep();
    expect((await fixture.service.getOrderView(ref)).recipients.map(({ status }) => status)).toEqual(["cancelled", "submitted"]);
    expect(fixture.payments.refund).toHaveBeenCalledTimes(1);
    expect(fixture.provider.submit).toHaveBeenCalledTimes(2);
  });

  it("recovers a lost provider response by reference outside the safe window", async () => {
    const fixture = setup();
    fixture.provider.submit.mockImplementationOnce(async ({ items }, beforeDispatch) => {
      await beforeDispatch?.(items[0].recipientIndex);
      throw new Error("provider response lost");
    });
    fixture.provider.lookupSubmission.mockResolvedValue({ recipientIndex: 0, providerOrderId: "mock_recovered", status: "submitted" });
    const ref = await pay(fixture);
    fixture.clock.offset = 24 * 60 * 60_000;
    await fixture.service.sweep();
    expect(await fixture.service.getOrderView(ref)).toMatchObject({ status: "submitted" });
    expect(fixture.provider.lookupSubmission).toHaveBeenCalledTimes(1);
    expect(fixture.provider.submit).toHaveBeenCalledTimes(2);
    expect(fixture.payments.refund).not.toHaveBeenCalled();
  });

  it("returns a partial cancellation and verifies a lost provider cancellation before retry", async () => {
    const fixture = setup();
    const ref = await pay(fixture);
    fixture.provider.cancel.mockResolvedValueOnce({ cancelled: true }).mockRejectedValueOnce(new Error("cancel response lost"));
    const result = await fixture.service.cancelOrder(ref, fixture.ctx);
    expect(result.recipients).toMatchObject([{ status: "cancelled", refundStatus: "refunded" }, { status: "submitted" }]);
    fixture.provider.status.mockResolvedValueOnce({ status: "cancelled" });
    await expect(fixture.service.cancelOrder(ref, fixture.ctx)).resolves.toMatchObject({ status: "refunded" });
    expect(fixture.provider.cancel).toHaveBeenCalledTimes(2);
    expect(fixture.payments.refund).toHaveBeenCalledTimes(2);
  });

  it("returns a pending card refund after the provider confirms cancellation and Stripe fails", async () => {
    const fixture = setup();
    const ref = await pay(fixture);
    fixture.provider.cancel.mockResolvedValueOnce({ cancelled: true }).mockResolvedValueOnce({ cancelled: false });
    fixture.payments.refund.mockRejectedValueOnce(new Error("temporarily unavailable"));
    await expect(fixture.service.cancelOrder(ref, fixture.ctx)).resolves.toMatchObject({
      recipients: [{ status: "cancelled", refundStatus: "pending" }, { status: "submitted" }],
    });
    fixture.clock.offset = 11 * 60_000;
    await fixture.service.sweep();
    expect((await fixture.service.getOrderView(ref)).recipients[0]).toMatchObject({ status: "cancelled", refundStatus: "refunded" });
    expect(fixture.provider.cancel).toHaveBeenCalledTimes(2);
  });

  it("rejects cancellation if no recipient can be stopped", async () => {
    const fixture = setup();
    const ref = await pay(fixture);
    fixture.provider.cancel.mockResolvedValue({ cancelled: false });
    await expect(fixture.service.cancelOrder(ref, fixture.ctx)).rejects.toMatchObject({
      code: "order_not_cancellable", opts: { status: 409 },
    });
    expect(fixture.payments.refund).not.toHaveBeenCalled();
  });

  it("lets admin resolve an inconclusive submission only after confirming the card was unsent", async () => {
    const fixture = setup();
    fixture.provider.submit.mockImplementationOnce(async ({ items }, beforeDispatch) => {
      await beforeDispatch?.(items[0].recipientIndex);
      throw new Error("provider response lost");
    });
    const ref = await pay(fixture);
    fixture.clock.offset = 24 * 60 * 60_000;
    await fixture.service.sweep();
    await expect(fixture.service.getOrderView(ref)).resolves.toMatchObject({ status: "failed" });
    await expect(fixture.service.adminRecover(ref, 0, "refund")).rejects.toMatchObject({ code: "order_not_cancellable" });
    await expect(fixture.service.adminRecover(ref, 0, "refund", true)).resolves.toMatchObject({
      status: "submitted", recipients: [{ status: "cancelled", refundStatus: "refunded" }, { status: "submitted" }],
    });
    expect(fixture.payments.refund).toHaveBeenCalledTimes(1);
    expect(fixture.provider.submit).toHaveBeenCalledTimes(2);
  });

  it("honors admin confirmation that a card was unsent when the provider lookup throws", async () => {
    const fixture = setup();
    fixture.provider.submit.mockImplementationOnce(async ({ items }, beforeDispatch) => {
      await beforeDispatch?.(items[0].recipientIndex);
      throw new Error("provider response lost");
    });
    const ref = await pay(fixture);
    fixture.provider.lookupSubmission.mockRejectedValue(new Error("provider lookup unavailable"));
    await expect(fixture.service.adminRecover(ref, 0, "refund", true)).resolves.toMatchObject({
      recipients: [{ status: "cancelled", refundStatus: "refunded" }, { status: "submitted" }],
    });
    expect(fixture.payments.refund).toHaveBeenCalledTimes(1);
  });

  it("lets a customer cancel a confirmed unsent recipient without a provider id", async () => {
    const fixture = setup();
    fixture.provider.submit.mockRejectedValueOnce(new Error("artwork upload interrupted"));
    fixture.provider.cancel.mockResolvedValue({ cancelled: false });
    const ref = await pay(fixture);
    const result = await fixture.service.cancelOrder(ref, fixture.ctx);
    expect(result.recipients.map(({ status }) => status)).toEqual(["cancelled", "submitted"]);
    expect(fixture.provider.cancel).toHaveBeenCalledTimes(1);
    expect(fixture.payments.refund).toHaveBeenCalledTimes(1);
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

describe.skipIf(!hasDb)("machine payments (MPP) with Postgres and sandbox payments", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    if (refs.length) await db.delete(orders).where(inArray(orders.ref, refs.splice(0)));
    if (keys.length) await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.key, keys.splice(0)));
  });

  function mppSetup() {
    const fixture = setup();
    vi.stubEnv("MPP_ENABLED", "true");
    vi.stubEnv("STRIPE_TEST_PROFILE_ID", "profile_test_fixture");
    const payRequest = (ref: string, authorization?: string, body = "{}") => new Request(`${SITE_URL}/api/v1/orders/${ref}/pay`, {
      method: "POST", headers: { "content-type": "application/json", ...(authorization && { authorization }) }, body,
    });
    async function challenge(ref: string) {
      const response = await fixture.service.payWithMppHttp(ref, payRequest(ref), fixture.ctx);
      expect(response.status).toBe(402);
      return response;
    }
    async function credential(ref: string, spt = `spt_test_${randomUUID()}`) {
      return Credential.serialize(Credential.from({ challenge: Challenge.fromResponse(await challenge(ref)), payload: { spt } }));
    }
    const pay = (ref: string, authorization: string) => fixture.service.payWithMppHttp(ref, payRequest(ref, authorization), fixture.ctx);
    async function prepared(order = input) {
      const result = await fixture.service.prepareOrder(order, { ...fixture.ctx, idempotencyKey: randomUUID() });
      refs.push(result.order.ref);
      const sessionId = new URL(result.payment.checkoutUrl).pathname.split("/").at(-1)!;
      return { ref: result.order.ref, payment: result.payment, sessionId };
    }
    const notRefunded = async () => ({ full: false, amount: 0, balance: 650 });
    return { ...fixture, payRequest, challenge, credential, pay, prepared, notRefunded };
  }

  async function eventsOf(ref: string, type: string) {
    const order = await readOrder(ref);
    return db.select().from(orderEvents).where(and(eq(orderEvents.orderId, order!.id), eq(orderEvents.type, type)));
  }

  it("offers MPP only when enabled and configured for the order's mode", async () => {
    const f = mppSetup();
    const { ref, payment } = await f.prepared();
    expect(payment.mpp).toEqual({ endpoint: `${SITE_URL}/api/v1/orders/${ref}/pay`, amount: 650, currency: "EUR" });
    vi.stubEnv("STRIPE_TEST_PROFILE_ID", "profile_livelike");
    expect((await f.prepared()).payment.mpp).toBeNull();
    await expect(f.service.payWithMppHttp(ref, f.payRequest(ref), f.ctx))
      .rejects.toMatchObject({ code: "mpp_unavailable", opts: { hint: expect.stringContaining(`${SITE_URL}/checkout/`) } });
    vi.stubEnv("STRIPE_TEST_PROFILE_ID", "profile_test_fixture");
    vi.stubEnv("MPP_ENABLED", "false");
    expect((await f.prepared()).payment.mpp).toBeNull();
  });

  it("challenges for the order's stored total and currency, whatever the request says", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    const response = await f.service.payWithMppHttp(ref, f.payRequest(ref, undefined, JSON.stringify({ amount: "0.01", currency: "usd" })), f.ctx);
    expect(response.status).toBe(402);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Challenge.fromResponse(response)).toMatchObject({
      method: "stripe", intent: "charge", realm: new URL(SITE_URL).host,
      request: { amount: "650", currency: "eur", methodDetails: { networkId: "profile_test_fixture", paymentMethodTypes: ["card", "link"] } },
    });
    expect(f.payments.chargeSharedToken).not.toHaveBeenCalled();
  });

  it("charges a credential once and marks the order paid through the Checkout payment path", async () => {
    const f = mppSetup();
    const { ref, sessionId } = await f.prepared();
    const authorization = await f.credential(ref, "spt_test_once");
    const response = await f.pay(ref, authorization);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.order).toMatchObject({ ref, status: "submitted", checkoutUrl: null });
    expect(response.headers.get("payment-receipt")).toBe(body.receipt);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(Receipt.deserialize(body.receipt)).toMatchObject({ method: "stripe", reference: "pi_mpp_fixture", status: "success" });
    const stored = (await readOrder(ref))!;
    expect(stored).toMatchObject({ paymentMethod: "mpp", stripePaymentIntentId: "pi_mpp_fixture", mppAttemptedAt: null, stripeCheckoutSessionId: sessionId });
    expect(f.payments.calculateSharedTokenTax).toHaveBeenCalledWith("test", {
      spt: "spt_test_once", currency: "eur", lines: [{ amount: 325, reference: "card-0" }, { amount: 325, reference: "card-1" }],
    }, `${mppPaymentKey(stored.id, "spt_test_once")}-tax`);
    expect(f.payments.chargeSharedToken).toHaveBeenCalledExactlyOnceWith("test", expect.objectContaining({
      amount: 650, currency: "eur", spt: "spt_test_once", taxCalculation: "taxcalc_fixture",
      metadata: expect.objectContaining({ ref, mode: "test", payment_method: "mpp" }),
    }), mppPaymentKey(stored.id, "spt_test_once"));
    expect(f.payments.expireCheckout).toHaveBeenCalledWith("test", sessionId);
    expect(f.provider.submit).toHaveBeenCalledTimes(2);
    expect(await eventsOf(ref, "paid")).toEqual([expect.objectContaining({ data: { method: "mpp" } })]);

    await expect(f.pay(ref, authorization)).rejects.toMatchObject({ code: "order_not_payable" });
    expect(f.payments.chargeSharedToken).toHaveBeenCalledTimes(1);
  });

  it("refuses orders that are not awaiting payment, before and after a challenge", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    const authorization = await f.credential(ref);
    await f.service.cancelOrder(ref, f.ctx);
    await expect(f.service.payWithMppHttp(ref, f.payRequest(ref), f.ctx)).rejects.toMatchObject({ code: "order_not_payable" });
    await expect(f.pay(ref, authorization)).rejects.toMatchObject({ code: "order_not_payable" });
    const expiring = await f.prepared();
    f.clock.offset = 73 * 60 * 60 * 1000;
    await expect(f.service.payWithMppHttp(expiring.ref, f.payRequest(expiring.ref), f.ctx)).rejects.toMatchObject({ code: "order_not_payable" });
    expect(f.payments.chargeSharedToken).not.toHaveBeenCalled();
  });

  it("does not charge when Checkout has already been paid", async () => {
    const f = mppSetup();
    const { ref, sessionId } = await f.prepared();
    const authorization = await f.credential(ref);
    f.payments.readCheckout.mockResolvedValue(paidCheckout(ref, sessionId));
    await expect(f.pay(ref, authorization)).rejects.toMatchObject({ code: "order_not_payable" });
    expect(f.payments.chargeSharedToken).not.toHaveBeenCalled();
    expect(await readOrder(ref)).toMatchObject({ status: "paid", paymentMethod: "checkout", stripePaymentIntentId: "pi_signed_fixture" });
  });

  it("refunds a Checkout payment that completes while the MPP charge runs", async () => {
    const f = mppSetup();
    const { ref, sessionId } = await f.prepared();
    const authorization = await f.credential(ref);
    f.payments.readChargeRefund.mockImplementation(f.notRefunded);
    f.payments.chargeSharedToken.mockImplementationOnce(async (_mode, charge) => {
      f.payments.readCheckout.mockResolvedValue(paidCheckout(ref, sessionId));
      return { id: "pi_mpp_fixture", status: "succeeded", amount: charge.amount, currency: charge.currency, replayed: false };
    });
    f.payments.expireCheckout.mockRejectedValue(new Error("The checkout is no longer open."));
    expect((await f.pay(ref, authorization)).status).toBe(200);
    const stored = (await readOrder(ref))!;
    expect(stored).toMatchObject({ paymentMethod: "mpp", stripePaymentIntentId: "pi_mpp_fixture" });
    expect(f.payments.refund).toHaveBeenCalledExactlyOnceWith("test", "pi_signed_fixture", `scp-duplicate-refund-${stored.id}-pi_signed_fixture`);
    expect(await eventsOf(ref, "duplicate_payment_refunded")).toEqual([
      expect.objectContaining({ data: { method: "checkout", paymentIntentId: "pi_signed_fixture", amount: 650 } }),
    ]);
  });

  it("refunds a Checkout payment whose webhook arrives after the MPP payment", async () => {
    const f = mppSetup();
    const { ref, sessionId } = await f.prepared();
    f.payments.readChargeRefund.mockImplementation(f.notRefunded);
    expect((await f.pay(ref, await f.credential(ref))).status).toBe(200);
    const { body, signature } = f.signPaid(ref, sessionId);
    await f.service.handleStripeEvent("test", body, signature);
    await f.service.handleStripeEvent("test", body, signature);
    expect(await readOrder(ref)).toMatchObject({ paymentMethod: "mpp", stripePaymentIntentId: "pi_mpp_fixture" });
    expect(f.payments.refund).toHaveBeenCalledWith("test", "pi_signed_fixture", expect.stringMatching(/^scp-duplicate-refund-/));
    expect(f.provider.submit).toHaveBeenCalledTimes(2);
  });

  it("finds a charge whose result was lost instead of charging a second token", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref, "spt_test_first"))).rejects.toMatchObject({ code: "payment_pending", opts: { retryable: false } });
    expect((await readOrder(ref))?.mppAttemptedAt).toBeInstanceOf(Date);
    f.payments.findMppPayment.mockResolvedValueOnce({ id: "pi_lost", status: "succeeded", amount: 650, currency: "eur" });
    await expect(f.pay(ref, await f.credential(ref, "spt_test_second"))).rejects.toMatchObject({ code: "order_not_payable" });
    expect(f.payments.chargeSharedToken).toHaveBeenCalledTimes(1);
    expect(f.payments.findMppPayment).toHaveBeenCalledWith("test", ref, expect.any(Date));
    expect(await readOrder(ref)).toMatchObject({ status: "paid", paymentMethod: "mpp", stripePaymentIntentId: "pi_lost", mppAttemptedAt: null });
  });

  it("never charges a second token when a lost charge turns out not to match the order", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "payment_pending" });
    f.payments.findMppPayment.mockResolvedValueOnce({ id: "pi_lost_partial", status: "succeeded", amount: 600, currency: "eur" });
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "order_not_payable" });
    expect(f.payments.chargeSharedToken).toHaveBeenCalledTimes(1);
    expect(await readOrder(ref)).toMatchObject({ status: "awaiting_payment", stripeRefundRequestedIntentId: "pi_lost_partial", mppAttemptedAt: null });
  });

  it("keeps the order payable after a declined token", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Your card was declined.", false));
    const declined = await f.pay(ref, await f.credential(ref));
    expect(declined.status).toBe(402);
    expect(await declined.json()).toMatchObject({ detail: expect.stringContaining("Your card was declined.") });
    expect(await readOrder(ref)).toMatchObject({ status: "awaiting_payment", mppAttemptedAt: null });
    expect((await f.pay(ref, await f.credential(ref))).status).toBe(200);
    expect(f.payments.findMppPayment).not.toHaveBeenCalled();
  });

  it("binds a credential to the order it was issued for", async () => {
    const f = mppSetup();
    const first = await f.prepared();
    const second = await f.prepared();
    const response = await f.pay(second.ref, await f.credential(first.ref));
    expect(response.status).toBe(402);
    expect(f.payments.chargeSharedToken).not.toHaveBeenCalled();
    expect(await readOrder(second.ref)).toMatchObject({ status: "awaiting_payment", mppAttemptedAt: null });
  });

  it("refunds the MPP PaymentIntent when a paid order is cancelled", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.readChargeRefund.mockImplementation(f.notRefunded);
    expect((await f.pay(ref, await f.credential(ref))).status).toBe(200);
    f.provider.cancel.mockResolvedValue({ cancelled: true });
    await f.service.cancelOrder(ref, f.ctx);
    expect(f.payments.refund).toHaveBeenCalledWith("test", "pi_mpp_fixture", expect.any(String), 325);
    expect(f.payments.refund).toHaveBeenCalledTimes(2);
  });

  it("records an MPP payment from its payment_intent.succeeded webhook and ignores Checkout intents", async () => {
    const f = mppSetup();
    const { ref, sessionId } = await f.prepared();
    const intent = (metadata: Record<string, string>) => {
      const body = JSON.stringify({ type: "payment_intent.succeeded", livemode: false, data: { object: {
        id: "pi_webhook", object: "payment_intent", status: "succeeded", amount: 650, amount_received: 650, currency: "eur", metadata,
      } } });
      return { body, signature: new Stripe("sk_test_fixture").webhooks.generateTestHeaderString({ payload: body, secret: WEBHOOK_SECRET }) };
    };
    const checkout = intent({ ref, mode: "test" });
    await f.service.handleStripeEvent("test", checkout.body, checkout.signature);
    expect(await readOrder(ref)).toMatchObject({ status: "awaiting_payment" });
    const mpp = intent({ ref, mode: "test", payment_method: "mpp" });
    await f.service.handleStripeEvent("test", mpp.body, mpp.signature);
    expect(await readOrder(ref)).toMatchObject({ status: "submitted", paymentMethod: "mpp", stripePaymentIntentId: "pi_webhook", stripeCheckoutUrl: null });
    expect(f.payments.expireCheckout).toHaveBeenCalledWith("test", sessionId);
  });

  it("recovers an unresolved MPP attempt before the sweep expires the order", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "payment_pending" });
    f.payments.findMppPayment.mockResolvedValue({ id: "pi_lost", status: "succeeded", amount: 650, currency: "eur" });
    f.clock.offset = 73 * 60 * 60 * 1000;
    await f.service.sweep(new Date(Date.now() + f.clock.offset));
    expect(await readOrder(ref)).toMatchObject({ paymentMethod: "mpp", stripePaymentIntentId: "pi_lost", mppAttemptedAt: null });
    expect((await readOrder(ref))?.status).not.toBe("expired");
  });

  it("never charges a second token while an earlier charge is unconfirmed, until the settle window passes", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref, "spt_test_first"))).rejects.toMatchObject({
      code: "payment_pending", opts: { status: 409, retryable: false, hint: expect.stringContaining("Do not pay again") },
    });
    await expect(f.pay(ref, await f.credential(ref, "spt_test_second"))).rejects.toMatchObject({ code: "payment_pending" });
    f.clock.offset = 20 * 60_000;
    f.payments.findMppPayment.mockResolvedValueOnce({ id: "pi_slow", status: "processing", amount: 650, currency: "eur" });
    await expect(f.pay(ref, await f.credential(ref, "spt_test_third"))).rejects.toMatchObject({ code: "payment_pending" });
    expect(f.payments.chargeSharedToken).toHaveBeenCalledTimes(1);
    expect((await readOrder(ref))?.mppAttemptedAt).toBeInstanceOf(Date);
    // Nothing reached Stripe after the window: the attempt is cleared and a new token may pay.
    expect((await f.pay(ref, await f.credential(ref, "spt_test_fourth"))).status).toBe(200);
    expect(f.payments.chargeSharedToken).toHaveBeenCalledTimes(2);
  });

  it("stops looking up a cancelled order's charge that Stripe has held open for a day", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "payment_pending" });
    f.payments.findMppPayment.mockResolvedValue({ id: "pi_stuck", status: "requires_action", amount: 650, currency: "eur" });
    await expect(f.service.cancelOrder(ref, f.ctx)).resolves.toMatchObject({ status: "cancelled" });
    f.clock.offset = 60 * 60_000;
    await f.service.sweep(new Date(Date.now() + f.clock.offset));
    expect((await readOrder(ref))?.mppAttemptedAt).toBeInstanceOf(Date);
    f.clock.offset = 25 * 60 * 60_000;
    await f.service.sweep(new Date(Date.now() + f.clock.offset));
    expect(await readOrder(ref)).toMatchObject({ status: "cancelled", mppAttemptedAt: null, stripeRefundRequestedIntentId: null });
    expect(f.payments.refund).not.toHaveBeenCalled();
  });

  it("answers a charge Stripe leaves processing as pending, not as a request to pay again", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockResolvedValueOnce({ id: "pi_processing", status: "processing", amount: 650, currency: "eur", replayed: false });
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "payment_pending", opts: { retryable: false } });
    expect((await readOrder(ref))?.mppAttemptedAt).toBeInstanceOf(Date);
  });

  it("refunds a lost MPP charge that succeeds after the order was paid through Checkout", async () => {
    const f = mppSetup();
    const { ref, sessionId } = await f.prepared();
    f.payments.readChargeRefund.mockImplementation(f.notRefunded);
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "payment_pending" });
    const { body, signature } = f.signPaid(ref, sessionId);
    await f.service.handleStripeEvent("test", body, signature);
    expect(await readOrder(ref)).toMatchObject({ paymentMethod: "checkout", stripePaymentIntentId: "pi_signed_fixture" });
    f.payments.findMppPayment.mockResolvedValue({ id: "pi_late", status: "succeeded", amount: 650, currency: "eur" });
    await f.service.sweep();
    const stored = (await readOrder(ref))!;
    expect(stored).toMatchObject({ stripePaymentIntentId: "pi_signed_fixture", mppAttemptedAt: null });
    expect(f.payments.refund).toHaveBeenCalledWith("test", "pi_late", `scp-duplicate-refund-${stored.id}-pi_late`);
  });

  it("still cancels an order when looking up an unconfirmed charge fails", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    f.payments.chargeSharedToken.mockRejectedValueOnce(new SharedTokenChargeError("Stripe did not confirm the payment.", "unknown"));
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({ code: "payment_pending" });
    f.payments.findMppPayment.mockRejectedValueOnce(new Error("Stripe unavailable"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(f.service.cancelOrder(ref, f.ctx)).resolves.toMatchObject({ status: "cancelled" });
    expect((await readOrder(ref))?.mppAttemptedAt).toBeInstanceOf(Date);
  });

  it("refuses a live machine payment before charging when VAT cannot be calculated", async () => {
    const f = mppSetup();
    vi.stubEnv("LIVE_MODE_ENABLED", "true");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "rk_live_fixture");
    vi.stubEnv("PRINTONE_LIVE_API_KEY", "printone_fixture");
    vi.stubEnv("STRIPE_PROFILE_ID", "profile_fixture");
    const { ref } = await f.prepared({ ...input, mode: "live" });
    f.payments.calculateSharedTokenTax.mockResolvedValue(null);
    await expect(f.pay(ref, await f.credential(ref))).rejects.toMatchObject({
      code: "mpp_unavailable", opts: { hint: expect.stringContaining(`${SITE_URL}/checkout/`) },
    });
    expect(f.payments.chargeSharedToken).not.toHaveBeenCalled();
    expect(await readOrder(ref)).toMatchObject({ status: "awaiting_payment", mppAttemptedAt: null });
  });

  it("applies the agent's maxAmount on the MCP path", async () => {
    const f = mppSetup();
    const { ref } = await f.prepared();
    await expect(f.service.payWithMppTool(ref, undefined, f.ctx, 649)).rejects.toMatchObject({ code: "amount_exceeds_max", opts: { field: "maxAmount" } });
    const challenge = await f.service.payWithMppTool(ref, undefined, f.ctx, 650);
    expect(challenge).toMatchObject({ kind: "challenge", paymentRequired: { httpStatus: 402, challenges: [expect.objectContaining({ method: "stripe" })] } });
    expect(f.payments.chargeSharedToken).not.toHaveBeenCalled();
  });
});

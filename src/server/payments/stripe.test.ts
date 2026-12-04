import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { quote } from "@/core/pricing";
import { SharedTokenChargeError, SPT_API_VERSION, stripeFor, stripePayments, verifyStripeEvent } from "./stripe";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Stripe Checkout tax configuration", () => {
  it.each(["live", "test"] as const)("handles an automatic tax configuration error in %s mode", async (mode) => {
    vi.stubEnv("LIVE_MODE_ENABLED", "true");
    vi.stubEnv("PRINTONE_LIVE_API_KEY", "fixture");
    vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_fixture");
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const create = vi.spyOn(stripeFor(mode).checkout.sessions, "create")
      .mockRejectedValueOnce(new Stripe.errors.StripeInvalidRequestError({ param: "automatic_tax.enabled" }))
      .mockResolvedValue({ id: "cs_fixture", url: "https://checkout.stripe.com/fixture", status: "open", expires_at: 1893456000 } as Stripe.Response<Stripe.Checkout.Session>);
    const checkout = stripePayments.createCheckout(mode, {
      ref: "scp_fixture", quote: quote({ countries: ["DE"], currency: "EUR" }, new Date()), buyerEmail: null, expiresAt: new Date(1893456000000),
    }, "fixture");

    if (mode === "live") {
      await expect(checkout).rejects.toMatchObject({ code: "payment_provider_error", opts: { hint: expect.stringMatching(/configure Stripe Tax/i) } });
      expect(create).toHaveBeenCalledTimes(1);
    } else {
      await expect(checkout).resolves.toMatchObject({ id: "cs_fixture" });
      expect(create).toHaveBeenNthCalledWith(2, expect.objectContaining({ automatic_tax: { enabled: false } }), expect.anything());
    }
  });
});

it("returns third-party payers through a session-scoped page", async () => {
  vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
  const create = vi.spyOn(stripeFor("test").checkout.sessions, "create").mockResolvedValue({
    id: "cs_test_fixture", url: "https://checkout.stripe.com/fixture", status: "open", expires_at: 1893456000,
  } as Stripe.Response<Stripe.Checkout.Session>);
  await stripePayments.createCheckout("test", {
    ref: "scp_test_" + "0".repeat(32), quote: quote({ countries: ["DE"], currency: "EUR" }, new Date()),
    buyerEmail: null, expiresAt: new Date(1893456000000),
  }, "fixture");
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    success_url: "https://sendchristmaspostcard.com/checkout/return?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: "https://sendchristmaspostcard.com/checkout/return?session_id={CHECKOUT_SESSION_ID}&cancelled=1",
  }), expect.anything());
});

it("can verify, look up and refund existing live payments after live ordering is disabled", async () => {
  vi.stubEnv("LIVE_MODE_ENABLED", "true");
  vi.stubEnv("PRINTONE_LIVE_API_KEY", "fixture");
  vi.stubEnv("STRIPE_LIVE_SECRET_KEY", "sk_live_fixture");
  vi.stubEnv("STRIPE_LIVE_WEBHOOK_SECRET", "whsec_fixture");
  const stripe = stripeFor("live");
  vi.spyOn(stripe.checkout.sessions, "retrieve").mockResolvedValue({ status: "complete" } as Stripe.Response<Stripe.Checkout.Session>);
  vi.spyOn(stripe.refunds, "create").mockResolvedValue({ status: "succeeded" } as Stripe.Response<Stripe.Refund>);
  const body = JSON.stringify({ livemode: true, type: "checkout.session.completed" });
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_fixture" });

  vi.stubEnv("LIVE_MODE_ENABLED", "false");
  expect(verifyStripeEvent("live", body, signature)).toMatchObject({ livemode: true });
  await expect(stripePayments.readCheckout("live", "cs_fixture")).resolves.toMatchObject({ status: "complete" });
  await expect(stripePayments.refund("live", "pi_fixture", "fixture")).resolves.toBeUndefined();
});

it("names the seller on the Stripe Checkout page so it matches the imprint", async () => {
  vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
  const create = vi.spyOn(stripeFor("test").checkout.sessions, "create").mockResolvedValue({
    id: "cs_test_fixture", url: "https://checkout.stripe.com/fixture", status: "open", expires_at: 1893456000,
  } as Stripe.Response<Stripe.Checkout.Session>);
  await stripePayments.createCheckout("test", {
    ref: "scp_test_" + "1".repeat(32), quote: quote({ countries: ["DE"], currency: "EUR" }, new Date()),
    buyerEmail: null, expiresAt: new Date(1893456000000),
  }, "fixture");
  const submit = create.mock.calls[0][0]?.custom_text?.submit;
  const message = submit ? submit.message : "";
  expect(message).toContain("Send Christmas Postcard");
  expect(message).toContain("Roman Tsyolkovskyi");
  expect(message).toContain("5273168534");
  expect(message).toContain("hello@sendchristmaspostcard.com");
  expect(message.length).toBeLessThanOrEqual(1200);
});

describe("test mode on production", () => {
  it("refuses mode test only when VERCEL_ENV is production", async () => {
    const { ensureModeAvailable } = await import("./stripe");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => ensureModeAvailable("test")).toThrowError(expect.objectContaining({
      code: "validation_failed", message: "Test mode is not available on sendchristmaspostcard.com.",
      opts: expect.objectContaining({ status: 400, field: "mode" }),
    }));
    for (const env of ["preview", "development"]) {
      vi.stubEnv("VERCEL_ENV", env);
      expect(() => ensureModeAvailable("test")).not.toThrow();
    }
  });
});

describe("Stripe Checkout currency, VAT and email", () => {
  async function checkoutParams(countries: string[], buyerEmail: string | null = null) {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const create = vi.spyOn(stripeFor("test").checkout.sessions, "create").mockResolvedValue({
      id: "cs_test_fixture", url: "https://checkout.stripe.com/fixture", status: "open", expires_at: 1893456000,
    } as Stripe.Response<Stripe.Checkout.Session>);
    await stripePayments.createCheckout("test", {
      ref: "scp_test_" + "2".repeat(32), quote: quote({ countries }, new Date()), buyerEmail, expiresAt: new Date(1893456000000),
    }, "fixture");
    return create.mock.calls[0][0]!;
  }

  it("lets Stripe show the payer their own currency while charging the order currency", async () => {
    const params = await checkoutParams(["DE", "PL"]);
    expect(params.adaptive_pricing).toEqual({ enabled: true });
    expect(params.currency).toBe("eur");
    expect(params.line_items).toEqual([expect.objectContaining({
      quantity: 2, price_data: expect.objectContaining({ currency: "eur", unit_amount: 325, tax_behavior: "inclusive" }),
    })]);
  });

  it.each([[["US"], "usd", 349], [["GB"], "gbp", 299], [["US", "GB"], "eur", 349]] as const)(
    "charges cards to %j in %s", async (countries, currency, firstUnit) => {
      const params = await checkoutParams([...countries]);
      expect(params.currency).toBe(currency);
      expect(params.line_items?.[0].price_data).toMatchObject({ currency, unit_amount: firstUnit });
    });

  it("keeps automatic tax and says the address only splits out the VAT", async () => {
    const params = await checkoutParams(["FR"]);
    expect(params.automatic_tax).toEqual({ enabled: true });
    const submit = params.custom_text?.submit;
    const message = submit ? submit.message : "";
    expect(message).toMatch(/^Prices include VAT\. Your address only splits out the VAT; the total does not change\. /);
    expect(message).toContain("Send Christmas Postcard is a service of");
    expect(message.length).toBeLessThanOrEqual(1200);
  });

  it("prefills the payer's email when the order has one and lets Stripe ask otherwise", async () => {
    expect((await checkoutParams(["NL"], "payer@example.com")).customer_email).toBe("payer@example.com");
    vi.restoreAllMocks();
    expect((await checkoutParams(["NL"])).customer_email).toBeUndefined();
  });

  it("keeps Adaptive Pricing when a test account retries without automatic tax", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const create = vi.spyOn(stripeFor("test").checkout.sessions, "create")
      .mockRejectedValueOnce(new Stripe.errors.StripeInvalidRequestError({ param: "automatic_tax.enabled" }))
      .mockResolvedValue({ id: "cs_fixture", url: "https://checkout.stripe.com/fixture", status: "open", expires_at: 1893456000 } as Stripe.Response<Stripe.Checkout.Session>);
    await stripePayments.createCheckout("test", {
      ref: "scp_test_" + "3".repeat(32), quote: quote({ countries: ["DE"] }, new Date()), buyerEmail: null, expiresAt: new Date(1893456000000),
    }, "fixture");
    expect(create).toHaveBeenNthCalledWith(2, expect.objectContaining({ automatic_tax: { enabled: false }, adaptive_pricing: { enabled: true } }), expect.anything());
  });
});

describe("Shared Payment Token charges (MPP)", () => {
  const charge = { amount: 650, currency: "eur", spt: "spt_fixture", metadata: { ref: "scp_fixture", mode: "test", payment_method: "mpp" } };

  it("charges the token with the documented preview request and our idempotency key", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const create = vi.spyOn(stripeFor("test").paymentIntents, "create").mockResolvedValue({
      id: "pi_fixture", status: "succeeded", amount: 650, amount_received: 650, currency: "eur", lastResponse: { headers: {} },
    } as unknown as Stripe.Response<Stripe.PaymentIntent>);
    await expect(stripePayments.chargeSharedToken("test", { ...charge, receiptEmail: "buyer@example.com", taxCalculation: "taxcalc_fixture" }, "scp-mpp-key"))
      .resolves.toEqual({ id: "pi_fixture", status: "succeeded", amount: 650, currency: "eur", replayed: false });
    expect(create).toHaveBeenCalledWith({
      amount: 650, currency: "eur", confirm: true,
      payment_method_data: { shared_payment_granted_token: "spt_fixture" },
      metadata: charge.metadata, receipt_email: "buyer@example.com",
      hooks: { inputs: { tax: { calculation: "taxcalc_fixture" } } },
    }, expect.objectContaining({ idempotencyKey: "scp-mpp-key", apiVersion: SPT_API_VERSION }));
  });

  it("reports an idempotent replay", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    vi.spyOn(stripeFor("test").paymentIntents, "create").mockResolvedValue({
      id: "pi_fixture", status: "succeeded", amount: 650, amount_received: 650, currency: "eur", lastResponse: { headers: { "idempotent-replayed": "true" } },
    } as unknown as Stripe.Response<Stripe.PaymentIntent>);
    await expect(stripePayments.chargeSharedToken("test", charge, "key")).resolves.toMatchObject({ replayed: true });
  });

  it.each([
    ["a card decline", new Stripe.errors.StripeCardError({ message: "Your card was declined." }), false],
    ["an exhausted token", new Stripe.errors.StripeInvalidRequestError({ message: "already in a deactivated state" }), false],
    ["a lost connection", new Stripe.errors.StripeConnectionError({ message: "socket hang up" }), "unknown"],
    ["an idempotency conflict", new Stripe.errors.StripeIdempotencyError({ message: "Keys for idempotent requests" }), "unknown"],
    ["a Stripe outage", new Stripe.errors.StripeAPIError({ message: "internal" }), "unknown"],
  ] as const)("classifies %s", async (_name, error, charged) => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    vi.spyOn(stripeFor("test").paymentIntents, "create").mockRejectedValue(error);
    const result = stripePayments.chargeSharedToken("test", charge, "key");
    await expect(result).rejects.toBeInstanceOf(SharedTokenChargeError);
    await expect(result).rejects.toMatchObject({ charged });
  });

  it("calculates tax-inclusive VAT at the token's card country", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const stripe = stripeFor("test");
    const raw = vi.spyOn(stripe, "rawRequest").mockResolvedValue({ payment_method_details: { card: { country: "DE" } } });
    const calc = vi.spyOn(stripe.tax.calculations, "create").mockResolvedValue({ id: "taxcalc_fixture" } as Stripe.Response<Stripe.Tax.Calculation>);
    const lines = [{ amount: 325, reference: "europe-1" }, { amount: 349, reference: "world-1" }];
    await expect(stripePayments.calculateSharedTokenTax("test", { spt: "spt_fixture", currency: "eur", lines }, "tax-key")).resolves.toBe("taxcalc_fixture");
    expect(raw).toHaveBeenCalledWith("GET", "/v1/shared_payment/granted_tokens/spt_fixture", undefined, expect.objectContaining({ apiVersion: SPT_API_VERSION }));
    expect(calc).toHaveBeenCalledWith({
      currency: "eur",
      line_items: lines.map((line) => ({ ...line, tax_behavior: "inclusive" })),
      customer_details: { address: { country: "DE" }, address_source: "billing" },
    }, expect.objectContaining({ idempotencyKey: "tax-key" }));
  });

  it.each([
    ["no card country", { payment_method_details: { card: {} } }, undefined],
    ["a country that needs a postal code", { payment_method_details: { card: { country: "US" } } },
      new Stripe.errors.StripeInvalidRequestError({ message: "For addresses with country=US, you must provide `postal_code`." })],
  ])("returns no calculation for %s", async (_name, token, refusal) => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const stripe = stripeFor("test");
    vi.spyOn(stripe, "rawRequest").mockResolvedValue(token);
    const calc = vi.spyOn(stripe.tax.calculations, "create");
    if (refusal) calc.mockRejectedValue(refusal);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(stripePayments.calculateSharedTokenTax("test", { spt: "spt_fixture", currency: "eur", lines: [{ amount: 325, reference: "europe-1" }] }, "k"))
      .resolves.toBeNull();
    if (!refusal) expect(calc).not.toHaveBeenCalled();
  });

  it("finds the order's succeeded MPP payment by listing recent PaymentIntents", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const ref = "scp_test_" + "2".repeat(32);
    const intents = [
      { id: "pi_checkout", status: "succeeded", amount: 650, currency: "eur", metadata: { ref, mode: "test" } },
      { id: "pi_other", status: "succeeded", amount: 650, currency: "eur", metadata: { ref: "scp_test_other", mode: "test", payment_method: "mpp" } },
      { id: "pi_declined", status: "requires_payment_method", amount: 650, currency: "eur", metadata: { ref, mode: "test", payment_method: "mpp" } },
      { id: "pi_mpp", status: "succeeded", amount: 650, amount_received: 650, currency: "eur", metadata: { ref, mode: "test", payment_method: "mpp" } },
    ];
    const list = vi.spyOn(stripeFor("test").paymentIntents, "list").mockReturnValue({
      async *[Symbol.asyncIterator]() { yield* intents; },
    } as unknown as Stripe.ApiListPromise<Stripe.PaymentIntent>);
    const since = new Date("2026-12-04T12:00:00.750Z");
    await expect(stripePayments.findMppPayment("test", ref, since)).resolves.toEqual({ id: "pi_mpp", status: "succeeded", amount: 650, currency: "eur" });
    const attempt = Date.UTC(2026, 11, 4, 12) / 1000;
    expect(list).toHaveBeenCalledWith({ created: { gte: attempt - 300, lte: attempt + 20 * 60 }, limit: 100 }, expect.anything());
  });

  it("reports an MPP payment Stripe is still processing, so no second token is charged meanwhile", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const ref = "scp_test_" + "4".repeat(32);
    const intents = [
      { id: "pi_declined", status: "requires_payment_method", amount: 650, currency: "eur", metadata: { ref, mode: "test", payment_method: "mpp" } },
      { id: "pi_processing", status: "processing", amount: 650, currency: "eur", metadata: { ref, mode: "test", payment_method: "mpp" } },
    ];
    vi.spyOn(stripeFor("test").paymentIntents, "list").mockReturnValue({
      async *[Symbol.asyncIterator]() { yield* intents; },
    } as unknown as Stripe.ApiListPromise<Stripe.PaymentIntent>);
    await expect(stripePayments.findMppPayment("test", ref, new Date())).resolves.toEqual({ id: "pi_processing", status: "processing", amount: 650, currency: "eur" });
  });

  it("never passes Stripe's error text to the caller", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(stripeFor("test").paymentIntents, "create").mockRejectedValue(new Stripe.errors.StripeCardError({
      message: "Your card has insufficient funds. internal-detail req_secret", decline_code: "insufficient_funds",
    } as never));
    const result = stripePayments.chargeSharedToken("test", { amount: 650, currency: "eur", spt: "spt_fixture", metadata: {} }, "key");
    await expect(result).rejects.toMatchObject({ charged: false, message: "The card was declined (insufficient_funds)." });
  });

  it("refuses a malformed token without calling Stripe", async () => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_fixture");
    const stripe = stripeFor("test");
    const create = vi.spyOn(stripe.paymentIntents, "create");
    const raw = vi.spyOn(stripe, "rawRequest");
    await expect(stripePayments.chargeSharedToken("test", { amount: 650, currency: "eur", spt: "../v1/charges", metadata: {} }, "key"))
      .rejects.toMatchObject({ charged: false });
    await expect(stripePayments.calculateSharedTokenTax("test", { spt: "..", currency: "eur", lines: [{ amount: 650, reference: "card-0" }] }, "k"))
      .resolves.toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(raw).not.toHaveBeenCalled();
  });
});

import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { quote } from "@/core/pricing";
import { stripeFor, stripePayments, verifyStripeEvent } from "./stripe";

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

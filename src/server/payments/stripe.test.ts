import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { quote } from "@/core/pricing";
import { stripeFor, stripePayments } from "./stripe";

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

import Stripe from "stripe";
import { BRAND, type Mode } from "@/core/constants";
import type { Quote } from "@/core/schemas";
import { testModeAllowed } from "@/core/test-mode";
import { ensureTestModeAllowed } from "@/server/mode-gate";
import { OWNER } from "@/content/legal";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";
import { externalTimeout, remainingTime } from "@/server/http/deadline";
import { CHECKOUT_RETURN_PATH } from "@/server/orders/checkout-return";
import { AppError } from "@/server/contracts";

export { ensureTestModeAllowed };

export type CreatedCheckout = { id: string; url: string; expiresAt: Date };
export type CheckoutPayment = Pick<Stripe.Checkout.Session,
  "id" | "metadata" | "client_reference_id" | "payment_status" | "payment_intent" | "currency" | "amount_total">;
export type CheckoutState = Pick<Stripe.Checkout.Session, "status"> & Partial<CheckoutPayment>;

export type ChargeRefund = { amount: number; full: boolean };

export type RefundableCharge = ChargeRefund & { balance: number };

export interface OrderPayments {
  createCheckout(mode: Mode, input: { ref: string; quote: Quote; buyerEmail: string | null; expiresAt: Date }, key: string): Promise<CreatedCheckout>;
  readCheckout(mode: Mode, id: string): Promise<CheckoutState>;
  readChargeRefund(mode: Mode, paymentIntentId: string): Promise<RefundableCharge>;
  findRefund(mode: Mode, paymentIntentId: string, key: string): Promise<number | null>;
  expireCheckout(mode: Mode, id: string): Promise<void>;
  refund(mode: Mode, paymentIntentId: string, key: string, amount?: number): Promise<void>;
}

const stripeClients = new Map<Mode, { key: string; stripe: Stripe }>();

export function liveOrdersEnabled(): boolean {
  return process.env.LIVE_MODE_ENABLED === "true" && Boolean(stripeKey("live") && process.env.PRINTONE_LIVE_API_KEY);
}

/** Gate for new work (prepare, upload, checkout): the test-mode rule, then live readiness. */
export function ensureModeAvailable(mode: Mode): void {
  ensureTestModeAllowed(mode);
  ensureLiveReady(mode);
}

/** Live readiness only. Used where a paid order must still be able to finish. */
export function ensureLiveReady(mode: Mode): void {
  if (mode === "test") return;
  if (!liveOrdersEnabled()) {
    throw new AppError("live_mode_unavailable", "Live orders are currently unavailable.", {
      status: 503, hint: testModeAllowed(process.env.VERCEL_ENV) ? 'Use mode "test" for now.' : "Try again later.",
    });
  }
}

function stripeKey(mode: Mode) {
  const key = process.env[mode === "live" ? "STRIPE_LIVE_SECRET_KEY" : "STRIPE_TEST_SECRET_KEY"];
  return key && (key.startsWith(`sk_${mode}_`) || key.startsWith(`rk_${mode}_`)) ? key : undefined;
}

export function stripeFor(mode: Mode): Stripe {
  const key = stripeKey(mode);
  if (!key) throw paymentError(false);
  const cached = stripeClients.get(mode);
  if (cached?.key === key) return cached.stripe;
  const stripe = new Stripe(key, { timeout: 15_000, maxNetworkRetries: 1 });
  stripeClients.set(mode, { key, stripe });
  return stripe;
}

function paymentError(retryable = true) {
  return new AppError("payment_provider_error", "Stripe Checkout is currently unavailable.", { status: 502, retryable });
}

function requestOptions(options: Stripe.RequestOptions = {}): Stripe.RequestOptions {
  if (remainingTime() === undefined) return options;
  return { ...options, timeout: externalTimeout(15_000), maxNetworkRetries: 0 };
}

const zoneName = { europe: "Europe delivery", world: "worldwide delivery" };

/**
 * Automatic tax shows "Tax: enter address to calculate" until Checkout has an address. Prices are VAT-inclusive,
 * so the address only splits the VAT out of the total. Stripe has no setting to show inclusive tax without one.
 */
const vatNotice = "Prices include VAT. Your address only splits out the VAT; the total does not change.";
/** Shown above the pay button so the seller named at checkout matches the imprint. */
const sellerNotice = `${BRAND} is a service of ${OWNER.legalName} (sole proprietorship, Poland, NIP ${OWNER.nip}). Questions about this order: ${CONTACT_EMAIL}.`;

export const stripePayments: OrderPayments = {
  async createCheckout(mode, input, key) {
    ensureModeAvailable(mode);
    const stripe = stripeFor(mode);
    const groups = new Map<string, { zone: keyof typeof zoneName; amount: number; count: number }>();
    for (const { zone, unitPrice } of input.quote.lines) {
      const groupKey = `${zone}:${unitPrice.amount}`;
      const group = groups.get(groupKey);
      if (group) group.count++;
      else groups.set(groupKey, { zone, amount: unitPrice.amount, count: 1 });
    }
    const metadata = { ref: input.ref, mode };
    const returnUrl = `${SITE_URL}${CHECKOUT_RETURN_PATH}?session_id={CHECKOUT_SESSION_ID}`;
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: "payment",
      currency: input.quote.total.currency.toLowerCase(),
      line_items: [...groups.values()].map(({ zone, amount, count }) => ({
        quantity: count,
        price_data: {
          currency: input.quote.total.currency.toLowerCase(),
          unit_amount: amount,
          tax_behavior: "inclusive",
          product_data: { name: `Christmas postcard: ${zoneName[zone]}` },
        },
      })),
      // Stripe may show the payer the total in their own currency (e.g. PLN, SEK). The session, PaymentIntent, tax
      // and refunds stay in the order currency, so the paid-amount check and VAT reporting are unchanged.
      adaptive_pricing: { enabled: true },
      automatic_tax: { enabled: true },
      allow_promotion_codes: false,
      custom_text: { submit: { message: `${vatNotice} ${sellerNotice}` } },
      billing_address_collection: "auto",
      // Checkout always asks for an email (for the receipt); a known one is prefilled.
      customer_email: input.buyerEmail ?? undefined,
      client_reference_id: input.ref,
      metadata,
      payment_intent_data: { metadata },
      expires_at: Math.floor(input.expiresAt.getTime() / 1000),
      success_url: returnUrl,
      cancel_url: `${returnUrl}&cancelled=1`,
    };
    try {
      let session: Stripe.Checkout.Session;
      try {
        session = await stripe.checkout.sessions.create(params, { idempotencyKey: key });
      } catch (error) {
        if (!(error instanceof Stripe.errors.StripeInvalidRequestError) || !error.param?.startsWith("automatic_tax")) throw error;
        if (mode === "live") {
          throw new AppError("payment_provider_error", "Stripe Checkout is currently unavailable.", {
            status: 502, hint: "Configure Stripe Tax for the live account before creating a checkout.",
          });
        }
        console.warn("Stripe automatic tax is unavailable for the configured account.");
        session = await stripe.checkout.sessions.create({ ...params, automatic_tax: { enabled: false } }, { idempotencyKey: `${key}-without-tax` });
      }
      if (session.status !== "open" || !session.url) throw paymentError();
      return { id: session.id, url: session.url, expiresAt: new Date(session.expires_at * 1000) };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw paymentError(!(error instanceof Stripe.errors.StripeInvalidRequestError));
    }
  },
  async readCheckout(mode, id) {
    const stripe = stripeFor(mode);
    try {
      return await stripe.checkout.sessions.retrieve(id, {}, requestOptions());
    } catch {
      throw paymentError();
    }
  },
  async readChargeRefund(mode, id) {
    const stripe = stripeFor(mode);
    try {
      const { latest_charge: charge } = await stripe.paymentIntents.retrieve(id, { expand: ["latest_charge"] }, requestOptions());
      if (!charge || typeof charge === "string") throw paymentError();
      return { amount: charge.amount_refunded, full: charge.refunded, balance: charge.amount - charge.amount_refunded };
    } catch {
      throw paymentError();
    }
  },
  async expireCheckout(mode, id) {
    const stripe = stripeFor(mode);
    try {
      await stripe.checkout.sessions.expire(id, {}, requestOptions({ idempotencyKey: `scp-expire-${id}` }));
    } catch {
      const { status } = await this.readCheckout(mode, id);
      if (status !== "expired") throw new AppError("order_not_cancellable", "The checkout is no longer open.", { status: 409 });
    }
  },
  async findRefund(mode, paymentIntentId, key) {
    const stripe = stripeFor(mode);
    try {
      let startingAfter: string | undefined;
      do {
        const page = await stripe.refunds.list({ payment_intent: paymentIntentId, limit: 100, starting_after: startingAfter }, requestOptions());
        const found = page.data.find((refund) =>
          refund.metadata?.scp_operation === key && refund.status !== "failed" && refund.status !== "canceled");
        if (found) return found.amount;
        startingAfter = page.has_more ? page.data.at(-1)?.id : undefined;
      } while (startingAfter);
      return null;
    } catch {
      throw paymentError();
    }
  },
  async refund(mode, paymentIntentId, key, amount) {
    const stripe = stripeFor(mode);
    try {
      const refund = await stripe.refunds.create({
        payment_intent: paymentIntentId, amount, metadata: { scp_operation: key },
      }, requestOptions({ idempotencyKey: key }));
      if (refund.status === "failed" || refund.status === "canceled") throw paymentError(false);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw paymentError(!(error instanceof Stripe.errors.StripeInvalidRequestError));
    }
  },
};

export function verifyStripeEvent(mode: Mode, body: string, signature: string): Stripe.Event {
  const secret = process.env[mode === "live" ? "STRIPE_LIVE_WEBHOOK_SECRET" : "STRIPE_TEST_WEBHOOK_SECRET"];
  if (!secret) throw paymentError(false);
  try {
    return stripeFor(mode).webhooks.constructEvent(body, signature, secret);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("validation_failed", "Invalid Stripe webhook signature.", { status: 401 });
  }
}

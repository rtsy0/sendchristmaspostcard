import { after } from "next/server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { BRAND, LIMITS, printProfileFor, type Mode, type PrintProfile, type ProviderName } from "@/core/constants";
import { nextPrintRunCovering } from "@/core/cutoffs";
import { assertShippable } from "@/core/countries";
import { canonicalPayloadHash } from "@/core/hash";
import { addressLineError, addressRequirementError, inputError, missingOrder } from "@/core/input-errors";
import { money } from "@/core/money";
import { assertMppAmountAllowed, mppAmount, mppCapExceeded, mppPaymentKey, mppScope } from "@/core/mpp";
import { canTransition, transition } from "@/core/order-state";
import { quote } from "@/core/pricing";
import { PrepareInputSchema, QuoteInputSchema, type OrderView, type PrepareInput, type PreparedOrder, type Quote } from "@/core/schemas";
import { sanitizeText } from "@/core/text";
import { AppError, type BlobStore, type Moderator, type RenderSpec, type RequestContext, type ResolvedFront } from "@/server/contracts";
import type { NewRecipientRow, PaymentMethod } from "@/server/db/schema";
import { createMockProvider, getFulfilmentProvider } from "@/server/fulfillment";
import { parseProviderWebhook } from "@/server/fulfillment/provider-webhooks";
import { routeFor } from "@/server/fulfillment/router";
import { checkBlocklist, mergeVerdicts, moderator } from "@/server/moderation";
import { ensureTestModeAllowed } from "@/server/mode-gate";
import { MPP_RECEIPT_META_KEY } from "@/server/payments/mpp";
import {
  chargeOverHttp, chargeOverMcp, hasMppCredential, mppAvailable, serializeReceipt,
  type McpPaymentRequired, type MppRoute, type MppStripeClient,
} from "@/server/payments/mpp-protocol";
import {
  ensureLiveReady, ensureModeAvailable, mppPaymentMetadata, SharedTokenChargeError, stripePayments, verifyStripeEvent,
  type CheckoutState, type MppPaymentIntent, type OrderPayments,
} from "@/server/payments/stripe";
import { SITE_URL } from "@/lib/site";
import { renderer } from "@/server/render";
import { withIdempotency, IDEMPOTENCY_TTL_MS } from "@/server/security/idempotency";
import { ipHash } from "@/server/security/ip";
import { blobStore, newBlobKey } from "@/server/storage/blob";
import { getUpload } from "@/server/uploads/service";
import { checkoutLink, stripeCheckoutTarget, upgradeCheckoutLink } from "./checkout-link";
import { acceptsTrackingStatus, advanceOrderStatus, createFulfilmentWorker, type ProviderForOrder } from "./fulfil";
import { markFullyRefunded, readChargeRefund, refundWholePayment } from "./refunds";
import { findCheckoutLink, findCheckoutOrder, findDraftRef, findPreview, findProviderRecipient, insertOrder, readOrder, storeChargeRefund, withOrderOperation, type OrderOperation, type OrderRecord } from "./repo";
import { CHECKOUT_RECONCILE_INTERVAL_MS, runOrderSweep } from "./sweep";
import { orderView, previewUrl } from "./views";

const HOUR_MS = 60 * 60 * 1000;
const CHECKOUT_TTL_MS = 23 * HOUR_MS;
// Stripe requires at least 30 minutes at the time it receives the request.
const MIN_CHECKOUT_LIFETIME_MS = 31 * 60 * 1000;
// An MPP charge with an unknown outcome blocks new charges until Stripe shows its PaymentIntent, or until this long
// has passed with no PaymentIntent at all (the request never reached Stripe).
const MPP_SETTLE_MS = 15 * 60 * 1000;
// A PaymentIntent Stripe still holds open after this long (say one waiting for an action nobody will take) no longer
// blocks the order. Its payment_intent.succeeded webhook still records or refunds it if it ever completes.
const MPP_ABANDON_MS = 24 * 60 * 60 * 1000;

export async function quoteOrder(input: unknown): Promise<Quote> {
  const parsed = QuoteInputSchema.safeParse(input);
  if (!parsed.success) throw inputError(parsed.error.issues[0]);
  // Without mode/format, estimate as a real order would go: live, A6 (the only format).
  const { mode = "live", format = "a6" } = parsed.data;
  ensureTestModeAllowed(mode);
  return quote(parsed.data, new Date(), { routeFor: (country) => routeFor(country, format, mode) });
}

function invalidInput(field?: string) {
  return new AppError("validation_failed", "Invalid order input.", { status: 400, field });
}

function unpayable() {
  return new AppError("order_not_payable", "This order is no longer payable.", { status: 409 });
}

function alreadyPaid() {
  return new AppError("order_not_payable", "This order is already paid.", { status: 409, hint: "Check the order status instead of paying again." });
}

/** A machine payment whose outcome is not known yet. The agent must not pay again: a second token could be charged too. */
function paymentPending(ref: string) {
  return new AppError("payment_pending", "A payment for this order is still being confirmed by Stripe.", {
    status: 409, retryable: false,
    hint: `Do not pay again. Check the order status in a minute (get_order_status, or GET /api/v1/orders/${ref}).`,
  });
}

function mppPayable(order: OrderRecord, at: Date) {
  return order.status === "awaiting_payment" && order.expiresAt > at && !order.paidAt
    && !order.stripePaymentIntentId && !order.stripeRefundRequestedIntentId;
}

/** The MPP offer in prepare output: only for modes with MPP configured and totals under the autonomous payment cap. */
function mppOffer(order: OrderRecord): PreparedOrder["payment"]["mpp"] {
  if (!mppAvailable(order.mode) || mppCapExceeded(order.totalAmount, order.currency)) return null;
  return { endpoint: `${SITE_URL}/api/v1/orders/${order.ref}/pay`, amount: order.totalAmount, currency: order.currency };
}

function sharedToken(payload: unknown) {
  const spt = payload && typeof payload === "object" && "spt" in payload ? payload.spt : undefined;
  return typeof spt === "string" && spt ? spt : undefined;
}

function notCancellable() {
  return new AppError("order_not_cancellable", "No remaining postcard could be cancelled.", { status: 409 });
}

function statusQuote(order: OrderRecord, now: Date): Quote {
  if (order.quote) return order.quote;
  // Lines and total come from the stored order, so orders kept in a currency no longer offered read back unchanged.
  const initial = quote({ countries: order.recipients.map(({ country }) => country) }, now);
  return {
    ...initial,
    total: money(order.totalAmount, order.currency),
    lines: initial.lines.map((line, index) => ({ ...line, unitPrice: money(order.recipients[index].unitAmount, order.currency) })),
  };
}

function sanitizeInput(input: PrepareInput, warnings: Set<string>): PrepareInput {
  function clean(value: string) {
    const result = sanitizeText(value);
    for (const warning of result.warnings) warnings.add(warning);
    return result.text;
  }
  const { card } = input;
  // Photo fronts used to default to fit "frame"; a frame named without it is now ignored, so say so.
  if (card.front.type === "photo" && card.front.fit !== "frame" && card.front.frameDesignId) {
    warnings.add(`frameDesignId is ignored because fit is "${card.front.fit}"; set fit to "frame" to print the photo in that frame.`);
  }
  if (input.locale) {
    try { Intl.getCanonicalLocales(input.locale); }
    catch { throw invalidInput("locale"); }
  }
  const sanitized = PrepareInputSchema.safeParse({
    ...input,
    card: { ...card, message: clean(card.message), from: card.from === undefined ? undefined : clean(card.from) },
    recipients: input.recipients.map(({ address, message }) => ({
      address: {
        ...address,
        name: clean(address.name), line1: clean(address.line1), city: clean(address.city), postalCode: clean(address.postalCode),
        line2: address.line2 === undefined ? undefined : clean(address.line2),
        state: address.state === undefined ? undefined : clean(address.state),
      },
      message: message === undefined ? undefined : clean(message),
    })),
  });
  if (!sanitized.success) throw inputError(sanitized.error.issues[0], undefined, input);
  return sanitized.data;
}

export type OrderServiceDeps = {
  payments?: OrderPayments;
  storage?: BlobStore;
  moderation?: Moderator;
  provider?: ProviderForOrder;
  now?: () => Date;
  deferReconciliation?: (task: () => Promise<void>) => void;
};

type CheckoutSnapshot = Pick<OrderRecord, "ref" | "status" | "stripeCheckoutSessionId" | "checkoutReconciledAt">;
type RecordedPayment = { intent: string; method: PaymentMethod; amount?: number | null; currency?: string | null };
/** What an MPP request reaches the service with: an HTTP request, or the `_meta` of an MCP tools/call. */
export type MppTransportInput = { transport: "http"; request: Request } | { transport: "mcp"; meta?: Record<string, unknown> };
export type MppToolResult =
  | { kind: "challenge"; paymentRequired: McpPaymentRequired }
  | { kind: "paid"; order: OrderView; receipt: string; meta: Record<string, unknown> };
type MppRun =
  | { kind: "challenge"; http?: Response; paymentRequired?: McpPaymentRequired }
  | { kind: "receipt"; receipt: string; headers?: Headers; meta?: Record<string, unknown> };
type ChargeOutcome = { kind: "none" | "refused" | "unknown" | "no_tax" } | { kind: "charged"; intent: MppPaymentIntent };
type CheckoutLinkResult = { kind: "missing" } | { kind: "unavailable" } | { kind: "redirect"; url: string };

const pinnedMock = createMockProvider();

export function createOrderService({
  payments = stripePayments,
  storage = blobStore,
  moderation = moderator,
  provider = (mode, name, readBlob, legacyTestOrder) => name === "mock" && mode === "test"
    ? pinnedMock
    : getFulfilmentProvider(mode, { provider: name === "mock" ? "printone" : name, readBlob, existingOrder: true, legacyTestOrder }),
  now = () => new Date(),
  deferReconciliation,
}: OrderServiceDeps = {}) {
  async function mustReadBlob(key: string) {
    const asset = await storage.getPrivate(key);
    if (!asset) throw new AppError("fulfilment_error", "The private artwork is unavailable.", { status: 503, retryable: true });
    return asset.data;
  }

  const fulfilment = createFulfilmentWorker({ storage, payments, moderation, provider, readBlob: mustReadBlob, now });

  function scheduleCheckoutReconciliation(order: CheckoutSnapshot) {
    if (!deferReconciliation || !checkoutLookupDue(order, now())) return;
    deferReconciliation(async () => {
      try {
        await withOrderOperation(order.ref, (op) => reconcileCheckout(op, now()));
      } catch (error) {
        if (!(error instanceof AppError && error.code === "idempotency_conflict")) {
          console.warn("Background Checkout reconciliation failed", { code: error instanceof AppError ? error.code : "unknown" });
        }
      }
    });
  }

  async function readOrderForStatus(ref: string) {
    const order = await readOrder(ref);
    if (!order) throw missingOrder();
    scheduleCheckoutReconciliation(order);
    return order;
  }

  async function getOrderView(ref: string) {
    return orderView(await readOrderForStatus(ref), now());
  }

  async function getOrderReview(ref: string) {
    const order = await readOrderForStatus(ref);
    const at = now();
    return {
      order: orderView(order, at),
      quote: statusQuote(order, at),
      backs: order.status === "awaiting_payment" && !order.paidAt && order.expiresAt > at
        ? order.recipients.map(({ backPreviewKey }) => backPreviewKey ? previewUrl(backPreviewKey) : null)
        : [],
    };
  }

  async function getCheckoutReturn(sessionId: string) {
    const order = await findCheckoutOrder(sessionId);
    if (!order) return null;
    scheduleCheckoutReconciliation(order);
    const at = now();
    return {
      ref: order.ref,
      paid: Boolean(order.paidAt || (order.status === "refunded" && order.stripePaymentIntentId)),
      front: order.frontPreviewKey && order.expiresAt > at ? previewUrl(order.frontPreviewKey) : null,
      // Each card's supplier: the one it was submitted to, else the live route it will take.
      nextPrint: nextPrintRunCovering(at, order.recipients.map(({ country, provider }) =>
        provider && provider !== "mock" ? provider : routeFor(country, "a6", order.mode))),
    };
  }

  async function getCheckoutLink(sessionId: string): Promise<CheckoutLinkResult> {
    const checkout = await findCheckoutLink(sessionId);
    if (!checkout) return { kind: "missing" };
    const at = now();
    if (checkout.status !== "awaiting_payment" || checkout.paidAt || checkout.expiresAt <= at
      || !checkout.stripeCheckoutExpiresAt || checkout.stripeCheckoutExpiresAt <= at || !checkout.stripeCheckoutUrl) {
      return { kind: "unavailable" };
    }
    const target = stripeCheckoutTarget(checkout.stripeCheckoutUrl);
    if (!target) return { kind: "unavailable" };
    ensureModeAvailable(checkout.mode);
    const session = await payments.readCheckout(checkout.mode, sessionId);
    return session.status === "open" ? { kind: "redirect", url: target.href } : { kind: "unavailable" };
  }

  async function getPreview(id: string) {
    const preview = await findPreview(id, now());
    if (!preview?.key) return null;
    return storage.getPrivate(preview.key);
  }

  async function createCheckout(ref: string, ctx: RequestContext) {
    return withOrderOperation(ref, async ({ order, update, renew, event }) => {
      const at = now();
      if (order.status !== "awaiting_payment" || order.expiresAt <= at) throw unpayable();
      ensureModeAvailable(order.mode);
      if (order.stripeCheckoutSessionId) {
        await renew();
        const existing = await payments.readCheckout(order.mode, order.stripeCheckoutSessionId);
        if (existing.status === "complete") throw unpayable();
        if (existing.status === "open") {
          if (order.stripeCheckoutUrl && order.stripeCheckoutExpiresAt && order.stripeCheckoutExpiresAt > at) {
            return { checkoutUrl: checkoutLink(order.stripeCheckoutSessionId), expiresAt: order.stripeCheckoutExpiresAt.toISOString() };
          }
          await payments.expireCheckout(order.mode, order.stripeCheckoutSessionId);
        }
        if (existing.status !== "open" && existing.status !== "expired") throw unpayable();
      }

      const earliestExpiry = at.getTime() + MIN_CHECKOUT_LIFETIME_MS;
      if (order.expiresAt.getTime() <= earliestExpiry) throw unpayable();
      let attempt = order.checkoutAttemptedAt;
      const existingAttempt = order.stripeCheckoutSessionId && attempt && order.stripeCheckoutExpiresAt && order.stripeCheckoutExpiresAt > attempt;
      if (!attempt || existingAttempt || attempt.getTime() + CHECKOUT_TTL_MS <= earliestExpiry) {
        attempt = new Date(Math.max(at.getTime(), (attempt?.getTime() ?? 0) + 1));
        await update({ checkoutAttemptedAt: attempt, stripeCheckoutSessionId: null, stripeCheckoutUrl: null, stripeCheckoutExpiresAt: null, checkoutReconciledAt: null });
      }
      const key = createHash("sha256").update(`${order.ref}:${attempt.toISOString()}`).digest("hex");
      const expiresAt = new Date(Math.min(attempt.getTime() + CHECKOUT_TTL_MS, order.expiresAt.getTime()));
      await renew();
      const session = await payments.createCheckout(order.mode, {
        ref: order.ref, quote: statusQuote(order, at), buyerEmail: order.buyerEmail, expiresAt,
      }, `scp-checkout-${key}`);
      await update({ stripeCheckoutSessionId: session.id, stripeCheckoutUrl: session.url, stripeCheckoutExpiresAt: session.expiresAt });
      await event("checkout_created", { surface: ctx.surface });
      return { checkoutUrl: checkoutLink(session.id), expiresAt: session.expiresAt.toISOString() };
    });
  }

  function messageTooLong(index: number, shared: boolean, printProfile: PrintProfile, measure: { lines: number; maxLines: number }) {
    const field = shared ? "card.message" : `recipients.${index}.message`;
    const room = `it needs ${measure.lines} lines, ${measure.maxLines} fit`;
    const germany = printProfile === "printone_a6_de";
    const hint = germany
      ? `Cards to Germany have less room for the message: shorten it to fit (${room})${shared ? `, or give recipients.${index} its own shorter message` : ""}.`
      : `Shorten ${field} (${room}) or choose a more compact font.`;
    const where = germany ? ` for recipient ${index} (Germany)` : shared ? "" : ` for recipient ${index}`;
    return new AppError("message_too_long", `This message does not fit on the card${where}.`, { status: 422, field, hint });
  }

  async function prepareOrder(raw: unknown, ctx: RequestContext): Promise<PreparedOrder> {
    const addressError = addressLineError(raw);
    if (addressError) throw addressError;
    const parsed = PrepareInputSchema.safeParse(raw);
    if (!parsed.success) throw inputError(parsed.error.issues[0], undefined, raw);
    // Checked on the raw input so a misnamed key (e.g. "region") can be named, then again because sanitizing can empty a field.
    const rawRequirementError = addressRequirementError(raw);
    if (rawRequirementError) throw rawRequirementError;
    const warnings = new Set<string>();
    const input = sanitizeInput(parsed.data, warnings);
    const requirementError = addressRequirementError(input);
    if (requirementError) throw requirementError;
    const { card, mode } = input;
    ensureModeAvailable(mode);
    const payloadHash = canonicalPayloadHash(input);
    const run = await withIdempotency(`prepare:${mode}`, ctx.idempotencyKey, payloadHash, async () => {
      const createdAt = now();
      const pending = ctx.idempotencyKey && await findDraftRef(mode, ctx.idempotencyKey, new Date(createdAt.getTime() - IDEMPOTENCY_TTL_MS));
      if (pending && pending.payloadHash !== payloadHash) {
        throw new AppError("idempotency_conflict", "This Idempotency-Key was already used with a different order.", { status: 409 });
      }
      const ref = pending ? pending.ref : `scp_${mode}_${randomBytes(16).toString("hex")}`;
      if (!pending) {
        const routed = input.recipients.map(({ address, message }, index) => {
          const { country } = address;
          assertShippable(country);
          const name = routeFor(country, card.format, mode);
          // print.one prints a wider address panel on cards to Germany, so each recipient is measured at its own geometry.
          const printProfile = printProfileFor(name, card.format, country);
          const effectiveMessage = message ?? card.message;
          const measure = renderer.measureMessage({ ...card, message: effectiveMessage, printProfile });
          if (!measure.fits) throw messageTooLong(index, message === undefined, printProfile, measure);
          if (measure.unsupportedChars.length) warnings.add("Some characters cannot be printed in the selected font.");
          return { index, address, name, printProfile, message: effectiveMessage };
        });
        // The destinations decide the currency; a `currency` in the input is ignored.
        const preparedQuote = quote({ countries: routed.map(({ address }) => address.country) }, createdAt, {
          locale: input.locale,
          routeFor: (country) => routeFor(country, card.format, mode),
        });
        const addresses = routed.flatMap(({ address }) => Object.values(address).filter((value) => typeof value === "string"));
        const addressVerdict = checkBlocklist(addresses);
        const texts = new Set([card.message, card.from ?? "", ...routed.map(({ message }) => message)]);
        const verdict = addressVerdict.decision === "reject" ? addressVerdict
          : mergeVerdicts(addressVerdict, await moderation.checkText([...texts]));
        if (verdict.decision === "reject") throw new AppError("content_rejected", "The postcard content could not be accepted.", { status: 422 });

        let front: ResolvedFront;
        let photoKey: string | null = null;
        if (card.front.type === "photo") {
          const upload = await getUpload(card.front.uploadId);
          if (!upload || upload.mode !== mode || upload.expiresAt <= createdAt) {
            throw new AppError("unknown_upload", "The photo upload is missing or expired.", { status: 404 });
          }
          const image = await mustReadBlob(upload.blobKey);
          front = { ...card.front, image };
        } else front = card.front;

        const storedKeys: string[] = [];
        async function put(kind: string, data: Buffer, ext = "png", contentType = "image/png") {
          const { key } = await storage.putPrivate(newBlobKey(mode, kind, ext), data, contentType);
          storedKeys.push(key);
          return key;
        }
        try {
          if (front.type === "photo") photoKey = await put("order-photo", front.image, "jpg", "image/jpeg");
          const spec: RenderSpec = { ...card, front, purpose: "preview", watermark: mode === "test" ? "TEST" : undefined };
          const frontPreviewKey = await put("preview", await renderer.renderFront(spec));
          const id = randomUUID();
          const items: NewRecipientRow[] = [];
          for (const recipient of routed) {
            const { index, address, message, name, printProfile } = recipient;
            const adapter = provider(mode, name, mustReadBlob);
            const line = preparedQuote.lines[index];
            items.push({
              orderId: id, index, address, message, country: address.country, zone: line.zone, unitAmount: line.unitPrice.amount,
              status: "pending", provider: adapter.name, printProfile,
              backPreviewKey: await put("preview", await renderer.renderBack({ ...spec, message, recipient: address, printProfile })),
            });
          }
          await insertOrder({
            id, ref, mode, status: "awaiting_payment", currency: preparedQuote.total.currency, totalAmount: preparedQuote.total.amount,
            card, buyerEmail: input.buyerEmail, payloadHash, frontPreviewKey, quote: preparedQuote, prepareWarnings: [...warnings],
            moderation: verdict, photoKey, idempotencyKey: ctx.idempotencyKey, ipHash: ipHash(ctx.ip),
            createdAt, updatedAt: createdAt, expiresAt: new Date(createdAt.getTime() + LIMITS.unpaidOrderTtlHours * HOUR_MS),
          }, items);
        } catch (error) {
          // A lost DB response can follow a committed batch. Leave its referenced artwork intact.
          const committed = await readOrder(ref).catch(() => undefined);
          if (committed === null) await storage.deletePrivate(storedKeys).catch(() => undefined);
          throw error;
        }
      }
      const payment = await createCheckout(ref, ctx);
      const order = await readOrder(ref);
      if (!order?.frontPreviewKey) throw missingOrder();
      const body: PreparedOrder = {
        order: orderView(order, now()),
        quote: statusQuote(order, now()),
        previews: {
          front: previewUrl(order.frontPreviewKey),
          backs: order.recipients.map(({ backPreviewKey }) => previewUrl(backPreviewKey!)),
        },
        payment: { ...payment, mpp: mppOffer(order) },
        payloadHash,
        warnings: order.prepareWarnings,
      };
      return { status: 201, body };
    });
    if (!run.replayed) return run.body;
    const { order, payment } = run.body;
    return {
      ...run.body,
      order: { ...order, checkoutUrl: order.checkoutUrl && upgradeCheckoutLink(order.checkoutUrl) },
      payment: { ...payment, checkoutUrl: upgradeCheckoutLink(payment.checkoutUrl) },
    };
  }

  async function submitOrder(ref: string) {
    await withOrderOperation(ref, async (op) => {
      ensureLiveReady(op.order.mode);
      await fulfilment.submitPaid(op);
    });
  }

  async function resumeWholeRefund(op: OrderOperation) {
    const { order } = op;
    if (order.stripeRefundRequestedIntentId && order.status !== "refunded") {
      await refundWholePayment(op, payments, order.stripeRefundRequestedIntentId);
    }
  }

  async function cancelOrder(ref: string, ctx: RequestContext) {
    // waitIfBusy: a status read just before may have started a background Checkout reconcile holding the order.
    return withOrderOperation(ref, async (op) => {
      const { order } = op;
      if (order.status === "cancelled" || order.status === "refunded") return orderView(order, now());
      await op.event("cancellation_requested", { surface: ctx.surface });
      // A machine payment whose result was lost is recorded first, so cancelling refunds it.
      if (order.status === "awaiting_payment") {
        try {
          await reconcileMppAttempt(op, now(), true);
        } catch (error) {
          // The sweep looks the attempt up again whatever the order's status, and refunds a late success.
          console.warn("Looking up an unconfirmed machine payment before cancelling failed", { code: error instanceof AppError ? error.code : "unknown" });
        }
      }
      if (order.status === "awaiting_payment") {
        if (order.stripeCheckoutSessionId) {
          await op.renew();
          await payments.expireCheckout(order.mode, order.stripeCheckoutSessionId);
        }
        for (const { index } of order.recipients) await op.updateRecipient(index, { status: "cancelled" });
        await op.update({ status: transition(order.status, "cancel"), stripeCheckoutUrl: null });
      } else if (order.stripeRefundRequestedIntentId) {
        await resumeWholeRefund(op);
      } else if ((order.status === "paid" || order.status === "held_for_review") && order.recipients.every((item) => !item.submitStartedAt && item.status === "pending")) {
        await refundWholePayment(op, payments);
      } else if (["submitted", "paid", "failed", "printed", "held_for_review"].includes(order.status)) {
        let stopped = false;
        for (const item of order.recipients) {
          const previousStatus = item.status;
          try {
            if (await fulfilment.cancelRecipient(op, item)) stopped = true;
          } catch {
            if (previousStatus !== item.status && ["cancelled", "rejected"].includes(item.status)) stopped = true;
            await op.event("recipient_cancellation_interrupted", { index: item.index });
          }
        }
        if (!stopped) throw notCancellable();
        await advanceOrderStatus(op, now());
      } else throw notCancellable();
      await op.event(order.status, { surface: ctx.surface });
      return orderView(order, now());
    }, { waitIfBusy: true });
  }

  async function adminDecide(ref: string, decision: "approve" | "reject") {
    return withOrderOperation(ref, async (op) => {
      const { order } = op;
      if (order.status !== "held_for_review") {
        throw new AppError("validation_failed", "This order is not awaiting review.", { status: 409 });
      }
      if (decision === "approve") {
        await op.update({ status: transition(order.status, "approve"), reviewApprovedAt: now() });
        await op.event("review_approved");
        await fulfilment.submitPaid(op);
      } else {
        await refundWholePayment(op, payments, order.stripePaymentIntentId, "rejected");
        await op.event("review_rejected");
      }
      return orderView(order, now());
    });
  }

  async function handleStripeEvent(mode: Mode, rawBody: string, signature: string) {
    const event = verifyStripeEvent(mode, rawBody, signature);
    if (event.livemode !== (mode === "live")) return;
    if (event.type === "charge.refunded") {
      const charge = event.data.object;
      const ref = charge.metadata?.ref;
      const intent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!ref || !intent || (!charge.refunded && !charge.amount_refunded)) return;
      const saved = await storeChargeRefund(ref, mode, intent, { full: charge.refunded, amount: charge.amount_refunded ?? 0 });
      if (saved?.intent === intent && saved.refunds[intent]?.full) {
        await withOrderOperation(ref, (op) => markFullyRefunded(op, intent));
      }
      return;
    }
    if (event.type === "payment_intent.succeeded") {
      // Only machine payments: Checkout PaymentIntents carry no payment_method metadata and settle via their session.
      const intent = event.data.object;
      const ref = intent.metadata?.ref;
      if (intent.metadata?.payment_method !== "mpp" || intent.metadata.mode !== mode || !ref || !await readOrder(ref)) return;
      await withOrderOperation(ref, async (op) => {
        if (op.order.mode !== mode) return;
        await settleMppPayment(op, {
          id: intent.id, status: intent.status, amount: intent.amount_received || intent.amount, currency: intent.currency,
        }, false);
      });
      return;
    }
    if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded"
        && event.type !== "checkout.session.async_payment_failed") return;
    const session = event.data.object;
    const ref = session.metadata?.ref;
    if (!ref || session.metadata?.mode !== mode || session.client_reference_id !== ref || !await readOrder(ref)) return;
    await withOrderOperation(ref, async (op) => {
      const { order } = op;
      if (order.mode !== mode || order.stripeCheckoutSessionId !== session.id) return;
      if (event.type === "checkout.session.async_payment_failed") {
        if (order.status === "awaiting_payment") await op.update({
          stripeCheckoutSessionId: null, stripeCheckoutUrl: null, stripeCheckoutExpiresAt: null, checkoutAttemptedAt: null,
        });
        return;
      }
      await applyCheckoutPayment(op, mode, session);
    });
  }

  async function applyCheckoutPayment(op: OrderOperation, mode: Mode, session: Partial<CheckoutState>, settleOnly = false) {
    const { order } = op;
    if (order.mode !== mode || !order.stripeCheckoutSessionId || order.stripeCheckoutSessionId !== session.id
        || session.metadata?.ref !== order.ref || session.metadata.mode !== mode || session.client_reference_id !== order.ref) return;
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (session.payment_status !== "paid" || !intent) return;
    const payment = { intent, method: "checkout" as const, amount: session.amount_total, currency: session.currency };
    if (await recordPayment(op, payment, settleOnly) && !settleOnly) await fulfilment.submitPaid(op);
  }

  /**
   * Records a succeeded payment as the order's payment, through the same states for Checkout and MPP. The first
   * payment recorded wins: any other payment for the order is refunded as a duplicate. Returns whether the order is
   * paid by this payment and may be fulfilled.
   */
  async function recordPayment(op: OrderOperation, payment: RecordedPayment, settleOnly: boolean, fresh = false) {
    const { order } = op;
    const recorded = order.stripePaymentIntentId ?? order.stripeRefundRequestedIntentId;
    if (recorded && recorded !== payment.intent) {
      await refundDuplicatePayment(op, payment);
      return false;
    }
    if (order.status === "refunded") return false;
    if (order.paymentMethod !== payment.method) await op.update({ paymentMethod: payment.method });
    // A charge confirmed moments ago in this request has no refund yet; dispatch checks again before printing.
    const refund = fresh ? { full: false } : await readChargeRefund(op, payments, payment.intent);
    if (refund.full) {
      await markFullyRefunded(op, payment.intent);
      return false;
    }
    const mismatched = payment.currency !== order.currency.toLowerCase() || payment.amount !== order.totalAmount;
    if (mismatched || order.status === "cancelled" || order.status === "expired") {
      if (settleOnly) {
        await op.update({ stripeRefundRequestedIntentId: payment.intent, stripeRefundDisposition: "cancelled" });
      } else {
        await refundWholePayment(op, payments, payment.intent);
      }
      if (mismatched) await op.event("payment_amount_mismatch");
      return false;
    }
    if (canTransition(order.status, "paid")) {
      await op.update({ status: transition(order.status, "paid"), stripePaymentIntentId: payment.intent, paidAt: now() });
      await op.event("paid", { method: payment.method });
    }
    return true;
  }

  /** Refunds a second payment for an order that another payment already paid (Checkout and MPP both completing). */
  async function refundDuplicatePayment(op: OrderOperation, { intent, method }: RecordedPayment) {
    const { order } = op;
    await op.renew();
    const refund = await payments.readChargeRefund(order.mode, intent);
    if (refund.full || refund.balance <= 0) return;
    const key = `scp-duplicate-refund-${order.id}-${intent}`;
    if (refund.amount === 0) await payments.refund(order.mode, intent, key);
    else await payments.refund(order.mode, intent, `${key}-remaining-${refund.balance}`, refund.balance);
    await op.event("duplicate_payment_refunded", { method, paymentIntentId: intent, amount: refund.balance });
  }

  /** Records a succeeded MPP PaymentIntent, closes the order's Checkout Session and, unless settling only, fulfils. */
  async function settleMppPayment(op: OrderOperation, intent: MppPaymentIntent, settleOnly: boolean, fresh = false) {
    const payment = { intent: intent.id, method: "mpp" as const, amount: intent.amount, currency: intent.currency };
    const paid = await recordPayment(op, payment, settleOnly, fresh);
    if (op.order.mppAttemptedAt) await op.update({ mppAttemptedAt: null });
    if (!paid) return false;
    await closeCheckout(op);
    if (!settleOnly) {
      try {
        await fulfilment.submitPaid(op);
      } catch (error) {
        // The payment is recorded; the dispatch sweep retries submission.
        console.warn("Submitting an MPP-paid order failed", { code: error instanceof AppError ? error.code : "unknown" });
      }
    }
    return true;
  }

  /** Expires the Checkout Session of an order paid another way. A Checkout payment that completed meanwhile is refunded. */
  async function closeCheckout(op: OrderOperation) {
    const { order } = op;
    const sessionId = order.stripeCheckoutSessionId;
    if (!sessionId || !order.stripeCheckoutUrl) return;
    try {
      await op.renew();
      await payments.expireCheckout(order.mode, sessionId);
    } catch {
      try {
        const session = await payments.readCheckout(order.mode, sessionId);
        if (session.status === "complete") await applyCheckoutPayment(op, order.mode, session, true);
      } catch (error) {
        // A Checkout payment that still completes is refunded as a duplicate when its webhook arrives.
        console.warn("Closing Checkout after a machine payment failed", { code: error instanceof AppError ? error.code : "unknown" });
      }
    }
    await op.update({ stripeCheckoutUrl: null });
  }

  /**
   * Settles an MPP charge whose result was lost, found by listing the mode's recent PaymentIntents. Runs whatever the
   * order's status: a late success on an order paid another way, cancelled or expired is refunded. The marker stays
   * while Stripe is still working on the PaymentIntent (up to a day), and is dropped once the settle window passes
   * with none at all.
   */
  async function reconcileMppAttempt(op: OrderOperation, at: Date, settleOnly: boolean) {
    const { order } = op;
    const since = order.mppAttemptedAt;
    if (!since) return;
    await op.renew();
    const intent = await payments.findMppPayment(order.mode, order.ref, since);
    if (intent?.status === "succeeded") await settleMppPayment(op, intent, settleOnly || order.status !== "awaiting_payment");
    else if (at.getTime() - since.getTime() >= (intent ? MPP_ABANDON_MS : MPP_SETTLE_MS)) await op.update({ mppAttemptedAt: null });
  }

  function mppUnavailable(order: OrderRecord, at: Date) {
    const { checkoutUrl } = orderView(order, at);
    return new AppError("mpp_unavailable", "Machine payments are unavailable for this order.", {
      status: 409, hint: checkoutUrl ? `Send the user the checkout link to pay instead: ${checkoutUrl}` : "Request a hosted checkout link for the order.",
    });
  }

  function assertMppPayable(order: OrderRecord, at: Date, maxAmount?: number) {
    if (!mppAvailable(order.mode)) throw mppUnavailable(order, at);
    ensureModeAvailable(order.mode);
    if (!mppPayable(order, at)) throw unpayable();
    assertMppAmountAllowed({ total: order.totalAmount, currency: order.currency, maxAmount });
  }

  /** The MPP charge request for an order: its stored total and currency, bound to the order by the challenge scope. */
  function mppRoute(order: OrderRecord, outcome?: { value: ChargeOutcome }): MppRoute {
    const { amount, decimals } = mppAmount(order.totalAmount, order.currency);
    const currency = order.currency.toLowerCase();
    const cards = order.recipients.length;
    const lines = order.recipients.map(({ index, unitAmount }) => ({ amount: unitAmount, reference: `card-${index}` }));
    const taxable = lines.reduce((total, line) => total + line.amount, 0) === order.totalAmount;
    return {
      amount, decimals, currency,
      description: `${BRAND}: ${cards} postcard${cards === 1 ? "" : "s"}`,
      scope: mppScope(order.ref),
      async paymentIntentOptions({ credential }) {
        const spt = sharedToken(credential.payload);
        const calculation = spt && taxable
          ? await payments.calculateSharedTokenTax(order.mode, { spt, currency, lines }, `${mppPaymentKey(order.id, spt)}-tax`)
          : null;
        // Like live Checkout, a live payment is only taken with its VAT recorded by Stripe Tax.
        if (!calculation && order.mode === "live") {
          if (outcome) outcome.value = { kind: "no_tax" };
          throw new Error("No tax calculation for this payment.");
        }
        return {
          metadata: mppPaymentMetadata(order.ref, order.mode),
          ...(order.buyerEmail && { receipt_email: order.buyerEmail }),
          ...(calculation && { hooks: { inputs: { tax: { calculation } } } }),
        };
      },
    };
  }

  /** A Stripe client for mppx that charges through OrderPayments, only for this order's amount, and records the outcome. */
  function chargingClient(op: OrderOperation, outcome: { value: ChargeOutcome }): MppStripeClient {
    const { order } = op;
    return { paymentIntents: { async create(params) {
      const { amount, currency, shared_payment_granted_token: spt, receipt_email: receiptEmail, hooks } = params as {
        amount: unknown; currency: unknown; shared_payment_granted_token: unknown;
        receipt_email?: string; hooks?: { inputs?: { tax?: { calculation?: string } } };
      };
      if (typeof spt !== "string" || !spt || amount !== order.totalAmount || currency !== order.currency.toLowerCase()) {
        throw new SharedTokenChargeError("The payment does not match this order.", false);
      }
      try {
        // Set before the charge, so a lost result is still found by reconciliation.
        if (!order.mppAttemptedAt) await op.update({ mppAttemptedAt: now() });
        await op.renew();
      } catch (error) {
        console.warn("Starting a machine payment failed", { code: error instanceof AppError ? error.code : "unknown" });
        throw new SharedTokenChargeError("The payment could not be started.", false);
      }
      try {
        const intent = await payments.chargeSharedToken(order.mode, {
          amount, currency, spt, receiptEmail, taxCalculation: hooks?.inputs?.tax?.calculation,
          // Not mppx's metadata: its per-challenge keys would turn a retry of the same token into a mismatched replay.
          metadata: mppPaymentMetadata(order.ref, order.mode),
        }, mppPaymentKey(order.id, spt));
        outcome.value = intent.status === "succeeded" ? { kind: "charged", intent }
          : intent.status === "processing" ? { kind: "unknown" } : { kind: "refused" };
        // No lastResponse: an idempotent replay of this order's own charge is the same payment, not a new one.
        return { id: intent.id, status: intent.status };
      } catch (error) {
        outcome.value = { kind: error instanceof SharedTokenChargeError && error.charged === false ? "refused" : "unknown" };
        throw error;
      }
    } } };
  }

  const challengeOnly: MppStripeClient = { paymentIntents: { create: async () => { throw new Error("Not charging without a credential."); } } };

  async function runMpp(order: OrderRecord, client: MppStripeClient, input: MppTransportInput, outcome?: { value: ChargeOutcome }): Promise<MppRun> {
    const route = mppRoute(order, outcome);
    if (input.transport === "http") {
      const result = await chargeOverHttp(order.mode, client, route, input.request);
      if (result.status === 402) return { kind: "challenge", http: result.challenge };
      const { headers } = result.withReceipt(new Response(null));
      return { kind: "receipt", headers, receipt: headers.get("payment-receipt") ?? "" };
    }
    const result = await chargeOverMcp(order.mode, client, route, { _meta: input.meta });
    if (result.status === 402) return { kind: "challenge", paymentRequired: result.challenge };
    const meta = (result.withReceipt({})._meta ?? {}) as Record<string, unknown>;
    return { kind: "receipt", meta, receipt: serializeReceipt(meta[MPP_RECEIPT_META_KEY] as Record<string, unknown>) };
  }

  /**
   * Pays an order with a Machine Payments Protocol credential (a Stripe Shared Payment Token). Without a credential
   * it returns the 402 challenge for the order's stored total. With one it charges once under the order lease and
   * records the payment through the same path as Checkout.
   */
  async function payWithMpp(ref: string, input: MppTransportInput, maxAmount?: number): Promise<MppRun & { order?: OrderView }> {
    const snapshot = await readOrder(ref);
    if (!snapshot) throw missingOrder();
    assertMppPayable(snapshot, now(), maxAmount);
    if (!hasMppCredential(input)) return runMpp(snapshot, challengeOnly, input);
    return withOrderOperation(ref, async (op) => {
      const { order } = op;
      assertMppPayable(order, now(), maxAmount);
      if (order.mppAttemptedAt) {
        await reconcileMppAttempt(op, now(), true);
        if (order.status !== "awaiting_payment") throw alreadyPaid();
        // A found payment that could not be applied leaves a refund pending: never charge a second token then.
        if (!mppPayable(order, now())) throw unpayable();
        // An earlier charge's outcome is still unknown: never charge a second token until it is known.
        if (order.mppAttemptedAt) throw paymentPending(order.ref);
      }
      if (order.stripeCheckoutSessionId) {
        await op.renew();
        const session = await payments.readCheckout(order.mode, order.stripeCheckoutSessionId);
        if (session.status === "complete") {
          await applyCheckoutPayment(op, order.mode, session, true);
          if (order.status !== "awaiting_payment") throw alreadyPaid();
          if (!mppPayable(order, now())) throw unpayable();
          throw new AppError("order_not_payable", "A Checkout payment for this order is still processing.", { status: 409, retryable: true });
        }
      }
      const previousAttempt = order.mppAttemptedAt;
      const outcome: { value: ChargeOutcome } = { value: { kind: "none" } };
      const result = await runMpp(order, chargingClient(op, outcome), input, outcome);
      const charged = outcome.value;
      if (charged.kind === "unknown") throw paymentPending(order.ref);
      if (charged.kind === "no_tax") {
        throw new AppError("mpp_unavailable", "VAT for this card cannot be calculated, so it cannot pay this order by machine payment.", {
          status: 409, hint: mppUnavailable(order, now()).opts.hint,
        });
      }
      if (charged.kind === "charged") {
        let paid: boolean;
        try {
          paid = await settleMppPayment(op, charged.intent, false, true);
        } catch (error) {
          // The charge stays marked on the order, so reconciliation and its webhook still record it.
          console.warn("Recording an MPP payment failed", { code: error instanceof AppError ? error.code : "unknown" });
          throw new AppError("payment_provider_error", "The payment was taken but is not recorded on the order yet.", {
            status: 502, retryable: false, hint: "Check the order status in a minute instead of paying again.",
          });
        }
        if (!paid) throw new AppError("order_not_payable", "The payment could not be applied to this order and is being refunded.", { status: 409 });
      } else if (order.mppAttemptedAt !== previousAttempt) {
        await op.update({ mppAttemptedAt: previousAttempt });
      }
      return result.kind === "receipt" ? { ...result, order: orderView(order, now()) } : result;
    }, { waitIfBusy: true });
  }

  /** REST: a 402 problem with the challenge in WWW-Authenticate, or 200 with the paid order and a Payment-Receipt. */
  async function payWithMppHttp(ref: string, request: Request, _ctx: RequestContext, maxAmount?: number): Promise<Response> {
    const result = await payWithMpp(ref, { transport: "http", request }, maxAmount);
    if (result.kind === "receipt") {
      const headers = new Headers(result.headers);
      headers.set("Cache-Control", "no-store");
      return Response.json({ order: result.order, receipt: result.receipt }, { headers });
    }
    const challenge = result.http!;
    const headers = new Headers(challenge.headers);
    const mppProblem = challenge.headers.get("content-type")?.includes("json")
      ? await challenge.json().catch(() => null) as { title?: string; detail?: string; hint?: string } | null
      : null;
    const code = challenge.status === 402 ? "payment_required" : "payment_provider_error";
    const detail = mppProblem?.detail ?? "Payment is required to pay this order.";
    headers.set("Content-Type", "application/problem+json");
    headers.set("Cache-Control", "no-store");
    return Response.json({
      type: `${SITE_URL}/docs/api.md#${code}`, title: mppProblem?.title ?? "payment required", status: challenge.status, detail,
      ...mppProblem,
      code, message: detail, retryable: challenge.status === 402,
      hint: challenge.status === 402
        ? "Pay the WWW-Authenticate Payment challenge with a Stripe Shared Payment Token the user approved, then retry with Authorization: Payment."
        : mppProblem?.hint,
    }, { status: challenge.status, headers });
  }

  /** MCP: the challenge as MPP payment-required data, or the paid order with the receipt for the result `_meta`. */
  async function payWithMppTool(ref: string, meta: Record<string, unknown> | undefined, _ctx: RequestContext, maxAmount: number): Promise<MppToolResult> {
    const result = await payWithMpp(ref, { transport: "mcp", meta }, maxAmount);
    if (result.kind === "receipt") return { kind: "paid", order: result.order!, receipt: result.receipt, meta: result.meta ?? {} };
    return { kind: "challenge", paymentRequired: result.paymentRequired! };
  }

  function checkoutLookupDue(order: CheckoutSnapshot, at: Date) {
    return order.status === "awaiting_payment" && order.stripeCheckoutSessionId
      && (!order.checkoutReconciledAt || at.getTime() - order.checkoutReconciledAt.getTime() >= CHECKOUT_RECONCILE_INTERVAL_MS);
  }

  async function reconcileCheckout(op: OrderOperation, at: Date, settleOnly = false) {
    const { order } = op;
    await reconcileMppAttempt(op, at, settleOnly);
    if (!order.stripeCheckoutSessionId || !checkoutLookupDue(order, at)) return null;
    await op.update({ checkoutReconciledAt: at });
    await op.renew();
    const session = await payments.readCheckout(order.mode, order.stripeCheckoutSessionId);
    if (session.status === "complete") await applyCheckoutPayment(op, order.mode, session, settleOnly);
    return session;
  }

  async function handleFulfilmentEvent(name: ProviderName, body: string, headers: Headers) {
    const updates = await parseProviderWebhook(name, body, headers, now());
    for (const { providerOrderId, status, mode } of updates) {
      const target = await findProviderRecipient(name, providerOrderId, mode);
      if (!target) continue;
      await withOrderOperation(target.ref, async (op) => {
        const { order } = op;
        if (order.status === "refunded") return;
        const item = order.recipients.find(({ index }) => index === target.index);
        if (!item || item.provider !== name || item.providerOrderId !== providerOrderId || !acceptsTrackingStatus(item.status, status)) return;
        await fulfilment.applyProviderStatus(op, item, status);
        await advanceOrderStatus(op);
      });
    }
  }

  async function adminRecover(ref: string, index: number, decision: "retry" | "refund", confirmedUnsent = false) {
    return withOrderOperation(ref, async (op) => {
      const { order } = op;
      const item = order.recipients.find((recipient) => recipient.index === index);
      if (!item || !order.paidAt || order.status === "refunded" || order.stripeRefundRequestedIntentId) throw notCancellable();
      if (decision === "retry") {
        await fulfilment.adminRetry(op, item);
      } else if (!await fulfilment.adminRefund(op, item, confirmedUnsent)) {
        throw notCancellable();
      }
      await advanceOrderStatus(op, now());
      return orderView(order, now());
    });
  }

  function sweep(at = now()) {
    return runOrderSweep(at, { storage, payments, worker: fulfilment, reconcileCheckout, resumeWholeRefund });
  }

  return {
    prepareOrder, getOrderView, getOrderReview, getCheckoutReturn, getCheckoutLink, getPreview, createCheckout, submitOrder, cancelOrder, adminDecide, adminRecover,
    handleStripeEvent, handleFulfilmentEvent, sweep, payWithMppHttp, payWithMppTool,
  };
}

export const {
  prepareOrder, getOrderView, getOrderReview, getCheckoutReturn, getCheckoutLink, getPreview, createCheckout, submitOrder, cancelOrder, adminDecide, adminRecover,
  handleStripeEvent, handleFulfilmentEvent, sweep, payWithMppHttp, payWithMppTool,
} = createOrderService({ deferReconciliation: after });

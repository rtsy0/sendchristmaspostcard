import { after } from "next/server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { LIMITS, printProfileFor, type Mode, type PrintProfile, type ProviderName } from "@/core/constants";
import { nextPrintRunCovering } from "@/core/cutoffs";
import { assertShippable } from "@/core/countries";
import { canonicalPayloadHash } from "@/core/hash";
import { addressLineError, addressRequirementError, inputError, missingOrder } from "@/core/input-errors";
import { money } from "@/core/money";
import { canTransition, transition } from "@/core/order-state";
import { quote } from "@/core/pricing";
import { PrepareInputSchema, QuoteInputSchema, type PrepareInput, type PreparedOrder, type Quote } from "@/core/schemas";
import { sanitizeText } from "@/core/text";
import { AppError, type BlobStore, type Moderator, type RenderSpec, type RequestContext, type ResolvedFront } from "@/server/contracts";
import type { NewRecipientRow } from "@/server/db/schema";
import { createMockProvider, getFulfilmentProvider } from "@/server/fulfillment";
import { parseProviderWebhook } from "@/server/fulfillment/provider-webhooks";
import { routeFor } from "@/server/fulfillment/router";
import { checkBlocklist, mergeVerdicts, moderator } from "@/server/moderation";
import { ensureTestModeAllowed } from "@/server/mode-gate";
import { ensureLiveReady, ensureModeAvailable, stripePayments, verifyStripeEvent, type CheckoutState, type OrderPayments } from "@/server/payments/stripe";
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
        payment: { ...payment, mpp: null },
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
    if (session.payment_status !== "paid" || !intent || (order.stripePaymentIntentId && order.stripePaymentIntentId !== intent)) return;
    if (order.status === "refunded") return;
    const refund = await readChargeRefund(op, payments, intent);
    if (refund.full) {
      await markFullyRefunded(op, intent);
      return;
    }
    const mismatched = session.currency !== order.currency.toLowerCase() || session.amount_total !== order.totalAmount;
    if (mismatched || order.status === "cancelled" || order.status === "expired") {
      if (settleOnly) {
        await op.update({ stripeRefundRequestedIntentId: intent, stripeRefundDisposition: "cancelled" });
      } else {
        await refundWholePayment(op, payments, intent);
      }
      if (mismatched) await op.event("payment_amount_mismatch");
      return;
    }
    if (canTransition(order.status, "paid")) {
      await op.update({ status: transition(order.status, "paid"), stripePaymentIntentId: intent, paidAt: now() });
      await op.event("paid");
    }
    if (!settleOnly) await fulfilment.submitPaid(op);
  }

  function checkoutLookupDue(order: CheckoutSnapshot, at: Date) {
    return order.status === "awaiting_payment" && order.stripeCheckoutSessionId
      && (!order.checkoutReconciledAt || at.getTime() - order.checkoutReconciledAt.getTime() >= CHECKOUT_RECONCILE_INTERVAL_MS);
  }

  async function reconcileCheckout(op: OrderOperation, at: Date, settleOnly = false) {
    const { order } = op;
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
    handleStripeEvent, handleFulfilmentEvent, sweep,
  };
}

export const {
  prepareOrder, getOrderView, getOrderReview, getCheckoutReturn, getCheckoutLink, getPreview, createCheckout, submitOrder, cancelOrder, adminDecide, adminRecover,
  handleStripeEvent, handleFulfilmentEvent, sweep,
} = createOrderService({ deferReconciliation: after });

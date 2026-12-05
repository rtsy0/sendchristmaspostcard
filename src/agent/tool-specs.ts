import { z } from "zod";
import { CURRENCY_RULE } from "@/core/currency";
import { addressLineError, addressRequirementError, inputError } from "@/core/input-errors";
import { PHOTO_SIZE_GUIDANCE } from "@/core/photo-size";
import { CUSTOM_ART_GUIDANCE, FRONT_CHOICE } from "@/lib/front-guidance";
import { AppError } from "@/server/contracts";
import { CheckoutLinkSchema, DesignsResultSchema, OrderViewSchema, PrepareInputSchema, PreparedOrderSchema, QuoteInputSchema, QuoteSchema, UploadInputSchema, UploadResultSchema } from "@/core/schemas";

const OrderRefInput = z.object({ ref: z.string().regex(/^scp_(test|live)_[a-f0-9]{32}$/).describe("Private order reference returned by prepare_postcard.") });
const idempotencyKey = z.string().min(1).max(255).optional().describe("Reuse this key only to retry the same request.");
const ReadOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const Writes = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

export const PREVIEW_RESOURCE_URI = "ui://postcard-preview";

export const TOOL_SPECS = {
  list_designs: {
    title: "List postcard designs", description: `Use when choosing the front. ${FRONT_CHOICE} Returns every ready-made Christmas design and photo frame with id, name, tags, whether it prints a greeting, and a thumbnail URL to show the user. A custom front goes through upload_photo.`,
    inputSchema: z.object({}), outputSchema: DesignsResultSchema, annotations: ReadOnly, method: "GET", path: "/api/v1/designs",
  },
  upload_photo: {
    title: "Upload a photo", description: `Use for a custom front: the user's own photo, or an image you created for them. Accepts a public HTTPS URL or base64 bytes (JPEG, PNG, WebP, HEIC, max 15 MB) and an explicit mode. Returns an uploadId for prepare_postcard, pixel size, a preview URL and quality warnings. ${PHOTO_SIZE_GUIDANCE} ${CUSTOM_ART_GUIDANCE}`,
    inputSchema: UploadInputSchema.extend({ idempotencyKey }), outputSchema: UploadResultSchema, annotations: { ...Writes, openWorldHint: true }, method: "POST", path: "/api/v1/uploads",
  },
  quote_postcard: {
    title: "Quote a postcard order", description: `Use before preparing, or whenever the user asks about price or timing. Takes one country per card; returns per-card prices (VAT and postage included), the total, order-by dates and whether each card will likely arrive before Christmas. ${CURRENCY_RULE} Never ask the user to choose a currency. Charges nothing.`,
    // The deprecated, ignored currency field is accepted by REST only; tools do not offer it (parsing strips it).
    inputSchema: QuoteInputSchema.omit({ currency: true }), outputSchema: QuoteSchema, annotations: ReadOnly, method: "POST", path: "/api/v1/quotes",
  },
  prepare_postcard: {
    title: "Prepare a postcard order", description: "Use once the design or photo, message, recipient addresses and mode are confirmed with the user. Returns the private order ref, front and per-recipient back previews, the locked quote, and a Send Christmas Postcard checkoutUrl that redirects to Stripe. Charges and mails nothing until the user pays.",
    inputSchema: PrepareInputSchema.omit({ currency: true }).extend({ idempotencyKey }), outputSchema: PreparedOrderSchema, annotations: Writes, method: "POST", path: "/api/v1/orders",
  },
  get_checkout_link: {
    title: "Get a checkout link", description: "Use when the checkout link expired or was lost and the order still awaits payment. Returns a Send Christmas Postcard checkoutUrl and its expiry. The link redirects the user to Stripe to pay.",
    inputSchema: OrderRefInput, outputSchema: CheckoutLinkSchema, annotations: { ...Writes, idempotentHint: true }, method: "POST", path: "/api/v1/orders/{ref}/checkout",
  },
  pay_with_mpp: {
    title: "Pay using MPP", description: "Use only when you can pay with a Machine Payments Protocol credential and the user explicitly approved paying this order's total. Card payment through a Stripe Shared Payment Token. Requires confirm=true and maxAmount in minor units. The first call fails with payment_required and the challenge in _meta[\"org.paymentauth/payment-required\"]; call again with the credential in _meta[\"org.paymentauth/credential\"] to get the paid order and a receipt. On payment_pending, do not pay again: check get_order_status in a minute. Orders above €100 or the equivalent fail; send the checkout link instead.",
    inputSchema: OrderRefInput.extend({ confirm: z.literal(true), maxAmount: z.number().int().positive() }),
    // Open world: a successful payment mails physical cards to arbitrary addresses.
    outputSchema: z.object({ order: OrderViewSchema, receipt: z.string() }), annotations: { ...Writes, destructiveHint: true, openWorldHint: true }, method: "POST", path: "/api/v1/orders/{ref}/pay",
  },
  get_order_status: {
    title: "Get order status", description: "Use after payment, or when the user asks where their cards are. Returns order and per-card status without recipient details. If Stripe confirms a completed payment whose notification was missed, checking status can start printing and mailing those cards.",
    inputSchema: OrderRefInput, outputSchema: OrderViewSchema, annotations: { ...Writes, destructiveHint: true, idempotentHint: true, openWorldHint: true }, method: "GET", path: "/api/v1/orders/{ref}",
  },
  cancel_order: {
    title: "Cancel an order", description: "Use only when the user asks to cancel. Takes the private order ref; unpaid orders are cancelled and paid orders are refunded if they have not gone to print. Returns the updated order; fails with order_not_cancellable once printing has started.",
    inputSchema: OrderRefInput, outputSchema: OrderViewSchema, annotations: { ...Writes, destructiveHint: true, idempotentHint: true }, method: "POST", path: "/api/v1/orders/{ref}/cancel",
  },
} as const;

export type ToolName = keyof typeof TOOL_SPECS;
export const TOOL_NAMES = Object.keys(TOOL_SPECS) as ToolName[];

/** Advertise pay_with_mpp only when the machine payments feature flag is on. */
export function listedToolNames(mppEnabled: boolean): ToolName[] {
  return mppEnabled ? TOOL_NAMES : TOOL_NAMES.filter((name) => name !== "pay_with_mpp");
}

export function parseToolInput(name: ToolName, input: unknown): Record<string, unknown> {
  if (name === "prepare_postcard") {
    const addressError = addressLineError(input);
    if (addressError) throw addressError;
  }
  if (name === "pay_with_mpp" && (!input || typeof input !== "object" || !("confirm" in input) || input.confirm !== true)) {
    throw new AppError("confirmation_required", "Paying needs the user's explicit approval of this payment.", {
      status: 400, field: "confirm", hint: "Show the user the order total, and once they approve it call again with confirm: true and maxAmount.",
    });
  }
  const result = TOOL_SPECS[name].inputSchema.safeParse(input ?? {});
  if (!result.success) throw inputError(result.error.issues[0], "Invalid tool input.", input);
  // Parsing strips unknown keys, so misnamed address keys (e.g. "region") are only visible here.
  const requirementError = name === "prepare_postcard" ? addressRequirementError(input) : undefined;
  if (requirementError) throw requirementError;
  return result.data;
}

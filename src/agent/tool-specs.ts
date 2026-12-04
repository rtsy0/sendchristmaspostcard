import { z } from "zod";
import { CheckoutLinkSchema, DesignsResultSchema, OrderViewSchema, PrepareInputSchema, PreparedOrderSchema, QuoteInputSchema, QuoteSchema, UploadInputSchema, UploadResultSchema } from "@/core/schemas";

const OrderRefInput = z.object({ ref: z.string().regex(/^scp_(test|live)_[a-f0-9]{32}$/).describe("Private order reference returned by prepare_postcard.") });
const idempotencyKey = z.string().min(1).max(255).optional().describe("Reuse this key only to retry the same request.");
const ReadOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const Writes = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

export const PREVIEW_RESOURCE_URI = "ui://postcard-preview";

export const TOOL_SPECS = {
  list_designs: {
    title: "List postcard designs", description: "List original Christmas postcard designs and photo frames with thumbnail URLs.",
    inputSchema: z.object({}), outputSchema: DesignsResultSchema, annotations: ReadOnly, method: "GET", path: "/api/v1/designs",
  },
  upload_photo: {
    title: "Upload a photo", description: "Upload a photo from a public HTTPS URL or base64 bytes. Select test or live mode explicitly.",
    inputSchema: UploadInputSchema.extend({ idempotencyKey }), outputSchema: UploadResultSchema, annotations: Writes, method: "POST", path: "/api/v1/uploads",
  },
  quote_postcard: {
    title: "Quote a postcard order", description: "Get the total, delivery estimates, and Christmas order-by dates for one card per destination.",
    inputSchema: QuoteInputSchema, outputSchema: QuoteSchema, annotations: ReadOnly, method: "POST", path: "/api/v1/quotes",
  },
  prepare_postcard: {
    title: "Prepare a postcard order", description: "Prepare an order with an explicit mode, preview both sides, and get a hosted Stripe checkout link. Preparation does not charge or mail anything.",
    inputSchema: PrepareInputSchema.extend({ idempotencyKey }), outputSchema: PreparedOrderSchema, annotations: Writes, method: "POST", path: "/api/v1/orders",
  },
  get_checkout_link: {
    title: "Get a checkout link", description: "Get or refresh the Stripe checkout link for a payable order. Share it with the customer for payment.",
    inputSchema: OrderRefInput, outputSchema: CheckoutLinkSchema, annotations: { ...Writes, idempotentHint: true }, method: "POST", path: "/api/v1/orders/{ref}/checkout",
  },
  pay_with_mpp: {
    title: "Pay using MPP", description: "Pay a prepared order using Machine Payments Protocol where enabled. Requires the customer's explicit confirmation and a maximum amount in minor units.",
    inputSchema: OrderRefInput.extend({ confirm: z.literal(true), maxAmount: z.number().int().positive() }),
    outputSchema: z.object({ order: OrderViewSchema, receipt: z.string() }), annotations: { ...Writes, destructiveHint: true }, method: "POST", path: "/api/v1/orders/{ref}/pay",
  },
  get_order_status: {
    title: "Get order status", description: "Read order and recipient status using a private order reference. The result omits names, addresses, and messages.",
    inputSchema: OrderRefInput, outputSchema: OrderViewSchema, annotations: ReadOnly, method: "GET", path: "/api/v1/orders/{ref}",
  },
  cancel_order: {
    title: "Cancel an order", description: "Request cancellation of an order using its private reference. Cards already in print may no longer be cancellable.",
    inputSchema: OrderRefInput, outputSchema: OrderViewSchema, annotations: { ...Writes, destructiveHint: true, idempotentHint: true }, method: "POST", path: "/api/v1/orders/{ref}/cancel",
  },
} as const;

export type ToolName = keyof typeof TOOL_SPECS;
export const TOOL_NAMES = Object.keys(TOOL_SPECS) as ToolName[];

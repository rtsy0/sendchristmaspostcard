import { z } from "zod";
import { BRAND, LIMITS } from "@/core/constants";
import { CURRENCY_RULE } from "@/core/currency";
import { PHOTO_SIZE_GUIDANCE } from "@/core/photo-size";
import { CUSTOM_ART_GUIDANCE } from "@/lib/front-guidance";
import { CheckoutLinkSchema, DesignsResultSchema, ModeSchema, OrderViewSchema, PrepareInputSchema, PreparedOrderSchema, QuoteInputSchema, QuoteSchema, UploadInputSchema, UploadResultSchema } from "@/core/schemas";
import { formatMoney } from "@/core/money";
import { SITE_URL } from "@/lib/site";
import { mppEnabled } from "@/server/payments/mpp";
import { CutoffsResultSchema, PricesResultSchema } from "./catalog";
import { ProblemSchema } from "./problem";

function schema(value: z.ZodType, io: "input" | "output" = "output") {
  const { $schema: _dialect, ...definition } = z.toJSONSchema(value, { io });
  void _dialect;
  return definition;
}

const idempotency = {
  name: "Idempotency-Key", in: "header", required: false,
  description: "Choose a fresh key for a new operation. Reuse it for retries of the same operation.",
  schema: { type: "string", maxLength: 255 },
};
const orderRef = { name: "ref", in: "path", required: true, description: "Private order capability, including its mode.",
  schema: { type: "string", pattern: "^scp_(test|live)_[a-f0-9]{32}$" } };
const imageRef = (name: string, pattern: string) => ({ name, in: "path", required: true, schema: { type: "string", pattern } });
const limited = {
  "RateLimit-Limit": { schema: { type: "integer" } },
  "RateLimit-Remaining": { schema: { type: "integer" } },
  "RateLimit-Reset": { schema: { type: "integer" }, description: "Seconds until the current window resets." },
};
const sampleOrder = {
  mode: "live", card: { front: { type: "design", designId: "gilded-greeting" }, message: "Merry Christmas!" },
  recipients: [{ address: { name: "Test Recipient", line1: "Dam 1", city: "Amsterdam", postalCode: "1012 JS", country: "NL" } }],
};

function jsonRequest(input: z.ZodType, example?: object) {
  return { required: true, content: { "application/json": { schema: schema(input, "input"), example } } };
}

function responses(output: z.ZodType, status: 200 | 201 = 200, rateLimited = true) {
  const failure = { description: "Structured API error", content: { "application/problem+json": { schema: schema(ProblemSchema) } } };
  return {
    [status]: { description: status === 201 ? "Resource created" : "Success", headers: rateLimited ? limited : undefined,
      content: { "application/json": { schema: schema(output) } } },
    ...(rateLimited ? { "429": { ...failure, description: "Rate limit reached", headers: { ...limited, "Retry-After": { schema: { type: "integer" } } } } } : {}),
    default: failure,
  };
}

function catalog(operationId: string, summary: string, output: z.ZodType) {
  return { get: { operationId, summary, responses: responses(output, 200, false) } };
}

function imageResponse(mediaType: string) {
  return {
    "200": { description: "Private image", content: { [mediaType]: { schema: { type: "string", format: "binary" } } } },
    "404": { description: "Image capability is expired or unknown" },
  };
}

const PaymentRequest = z.object({
  confirm: z.literal(true).optional(),
  maxAmount: z.number().int().positive().optional().describe("Refuse to charge more than this, in minor units."),
});
const PaymentResult = z.object({
  order: OrderViewSchema, receipt: z.string().describe("The MPP receipt, the same value as the Payment-Receipt header."),
});
const problemContent = { "application/problem+json": { schema: schema(ProblemSchema) } };

/** Machine Payments Protocol: a 402 challenge, then the same request with the Payment credential. Listed only while enabled. */
function payOperation() {
  const cap = formatMoney(LIMITS.mppMaxOrderMinor, "EUR");
  return { post: {
    operationId: "pay_with_mpp", summary: "Pay a prepared order by card with a Machine Payments Protocol credential",
    description: `Card payments through Stripe Shared Payment Tokens. Pay only after the user explicitly approves the total. Without a credential the response is 402 with a WWW-Authenticate: Payment challenge for the order's stored total; retry with Authorization: Payment <credential>. Orders up to ${cap} or the equivalent; pay larger orders through the checkout link.`,
    parameters: [orderRef],
    security: [{ mpp: [] }],
    requestBody: { required: false, content: jsonRequest(PaymentRequest, { maxAmount: 650 }).content },
    "x-payment-info": { offers: [{
      protocol: "mpp", method: "stripe", intent: "charge", paymentMethodTypes: ["card", "link"],
      amount: "prepared order total", currency: "prepared order currency", maxOrder: `${cap} or the equivalent`,
    }] },
    responses: {
      ...responses(PaymentResult),
      "200": { description: "Paid", headers: {
        ...limited, "Payment-Receipt": { schema: { type: "string" }, description: "MPP receipt for the charge." },
      }, content: { "application/json": { schema: schema(PaymentResult) } } },
      "402": { description: "Payment required: pay the challenge, then retry with the credential", headers: {
        "WWW-Authenticate": { schema: { type: "string" }, description: "Payment challenge (method stripe, intent charge) for the order's total." },
      }, content: problemContent },
      "409": { description: "Machine payments unavailable, order not payable, total above the machine payment limit, or payment_pending: an earlier payment is not confirmed yet, so do not pay again", content: problemContent },
      "422": { description: "Order total above maxAmount", content: problemContent },
    },
  } };
}

export function buildOpenApi() {
  return {
    openapi: "3.1.0",
    info: { title: BRAND, version: "1.0.0", description: "Guest access with no API key. Keep order references and preview links private. An order reference carries the mode selected when it was prepared. Versioning: within v1 changes are additive only; a breaking change ships as /api/v2 with at least six months of overlap, and deprecated endpoints send Deprecation and Sunset headers. Policy: https://sendchristmaspostcard.com/docs/api#versioning-and-deprecation" },
    servers: [{ url: SITE_URL }],
    security: [],
    paths: {
      "/api/v1/designs": catalog("list_designs", "List postcard designs and photo frames", DesignsResultSchema),
      "/api/v1/prices": catalog("list_prices", "List tax-inclusive per-card prices in EUR, USD and GBP", PricesResultSchema),
      "/api/v1/cutoffs": catalog("list_cutoffs", "List delivery estimates and Christmas order-by dates", CutoffsResultSchema),
      "/api/v1/quotes": { post: {
        operationId: "quote_postcard", summary: "Quote one card per destination", description: CURRENCY_RULE, parameters: [idempotency],
        requestBody: jsonRequest(QuoteInputSchema, { countries: ["NL"], format: "a6" }),
        responses: responses(QuoteSchema),
      } },
      "/api/v1/uploads": { post: {
        operationId: "upload_photo", summary: "Upload a photo with an explicit mode", parameters: [idempotency],
        requestBody: { required: true, content: {
          ...jsonRequest(UploadInputSchema).content,
          "multipart/form-data": { schema: { type: "object", required: ["mode", "file"], properties: {
            mode: schema(ModeSchema), file: { type: "string", format: "binary", description: `Photo, up to ${LIMITS.maxUploadBytes / 1024 / 1024} MB.` },
          } } },
        } }, responses: responses(UploadResultSchema, 201),
        description: `${PHOTO_SIZE_GUIDANCE} ${CUSTOM_ART_GUIDANCE}`,
      } },
      "/api/v1/uploads/{id}/preview": { get: {
        operationId: "get_upload_preview", summary: "View a private uploaded image", parameters: [imageRef("id", "^up_[a-f0-9]{32}$")], responses: imageResponse("image/jpeg"),
      } },
      "/api/v1/previews/{id}": { get: {
        operationId: "get_order_preview", summary: "View a private prepared card preview", parameters: [imageRef("id", "^[a-f0-9]{32}\\.png$")], responses: imageResponse("image/png"),
      } },
      "/api/v1/orders": { post: {
        operationId: "prepare_postcard", summary: "Prepare an order with previews and Stripe Checkout",
        description: `${CURRENCY_RULE} The Stripe checkout page asks the payer for an email for the receipt; buyerEmail fills it in.`, parameters: [idempotency],
        requestBody: jsonRequest(PrepareInputSchema, sampleOrder), responses: responses(PreparedOrderSchema, 201),
      } },
      "/api/v1/orders/{ref}": { get: {
        operationId: "get_order_status", summary: "Read status without recipient personal data", parameters: [orderRef], responses: responses(OrderViewSchema),
      } },
      "/api/v1/orders/{ref}/checkout": { post: {
        operationId: "get_checkout_link", summary: "Return the hosted checkout link for a payable order", parameters: [orderRef, idempotency],
        responses: responses(CheckoutLinkSchema),
      } },
      "/api/v1/orders/{ref}/cancel": { post: {
        operationId: "cancel_order", summary: "Cancel cards that have not gone to print", parameters: [orderRef, idempotency], responses: responses(OrderViewSchema),
      } },
      ...(mppEnabled() ? { "/api/v1/orders/{ref}/pay": payOperation() } : {}),
    },
    ...(mppEnabled() ? { components: { securitySchemes: {
      mpp: { type: "http", scheme: "Payment", description: "Machine Payments Protocol credential (paymentauth.org) answering the 402 challenge." },
    } } } : {}),
  };
}

import { z } from "zod";
import { BRAND, LIMITS } from "@/core/constants";
import { CURRENCY_RULE } from "@/core/currency";
import { PHOTO_SIZE_GUIDANCE } from "@/core/photo-size";
import { CheckoutLinkSchema, DesignsResultSchema, ModeSchema, OrderViewSchema, PrepareInputSchema, PreparedOrderSchema, QuoteInputSchema, QuoteSchema, UploadInputSchema, UploadResultSchema } from "@/core/schemas";
import { SITE_URL } from "@/lib/site";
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

const PaymentRequest = z.object({ confirm: z.literal(true), maxAmount: z.number().int().positive() });
const PaymentResult = z.object({ order: OrderViewSchema, receipt: z.string() });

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
        description: PHOTO_SIZE_GUIDANCE,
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
      "/api/v1/orders/{ref}/pay": { post: {
        operationId: "pay_with_mpp", summary: "Pay the prepared total using the Stripe Machine Payments Protocol offer when enabled",
        parameters: [orderRef, idempotency], requestBody: jsonRequest(PaymentRequest, { confirm: true, maxAmount: 350 }),
        "x-payment-info": { offers: [{ protocol: "mpp", method: "stripe", intent: "charge", amount: "prepared order total", currency: "prepared order currency" }] },
        responses: { ...responses(PaymentResult),
          "402": { description: "Payment challenge", headers: { "WWW-Authenticate": { schema: { type: "string" } } } },
          "409": { description: "Machine payments unavailable or order not payable", content: { "application/problem+json": { schema: schema(ProblemSchema) } } },
        },
      } },
    },
  };
}

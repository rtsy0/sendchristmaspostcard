import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import sharp from "sharp";
import { publicError } from "@/core/input-errors";
import type { ErrorCode, PreparedOrder } from "@/core/schemas";
import { SITE_URL } from "@/lib/site";
import { AppError, type RateLimitBucket, type RequestContext } from "@/server/contracts";
import { catalogDesigns } from "@/server/http/catalog";
import { recordTraffic } from "@/server/http/traffic";
import { cancelOrder, createCheckout, getOrderView, getPreview, payWithMppTool, prepareOrder, quoteOrder } from "@/server/orders/service";
import { withIdempotency } from "@/server/security/idempotency";
import { ipHash } from "@/server/security/ip";
import { rateLimit } from "@/server/security/ratelimit";
import { createUpload } from "@/server/uploads/service";
import { MPP_PAYMENT_REQUIRED_META_KEY, mppEnabled } from "@/server/payments/mpp";
import { listedToolNames, parseToolInput, PREVIEW_RESOURCE_URI, TOOL_SPECS, type ToolName } from "./tool-specs";

const resourceMime = "text/html;profile=mcp-app";
const ui = { ui: { resourceUri: PREVIEW_RESOURCE_URI } };
const actionBuckets: Partial<Record<ToolName, RateLimitBucket>> = {
  quote_postcard: "quote", upload_photo: "upload", prepare_postcard: "prepare", get_checkout_link: "checkout",
  get_order_status: "status", cancel_order: "checkout", pay_with_mpp: "pay",
};

async function limitTool(name: ToolName, context: RequestContext, input: unknown) {
  async function check(bucket: RateLimitBucket, key: string) {
    const allowed = await rateLimit(bucket, key);
    if (!allowed.ok) throw new AppError("rate_limited", "Too many tool calls.", { retryable: true, hint: `Retry after ${allowed.resetSeconds} seconds.` });
  }
  const key = ipHash(context.ip);
  await check("mcp", key);
  const bucket = actionBuckets[name];
  if (bucket) {
    await check(bucket, key);
    if (input && typeof input === "object" && "ref" in input && typeof input.ref === "string") await check(bucket, `order-${ipHash(input.ref)}`);
  }
}

async function previewImages(prepared: PreparedOrder) {
  const urls = [prepared.previews.front, prepared.previews.backs[0]].filter(Boolean);
  const images = await Promise.all(urls.map(async (url) => {
    const id = new URL(url).pathname.split("/").at(-1);
    const preview = id && await getPreview(id);
    if (!preview) return null;
    const data = await sharp(preview.data).resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
    return { type: "image" as const, mimeType: "image/jpeg", data: data.toString("base64") };
  }));
  return images.filter((image) => image !== null);
}

type ToolCallMeta = Record<string, unknown> | undefined;
type ToolResult = { structured: Record<string, unknown>; meta?: Record<string, unknown>; status?: number; errorCode?: ErrorCode };

/**
 * MPP over MCP: a payment-required tool error carrying the challenge in `_meta["org.paymentauth/payment-required"]`,
 * or the paid order with the receipt in `_meta["org.paymentauth/receipt"]`. The credential arrives in the request `_meta`.
 */
async function payWithMpp(input: Record<string, unknown>, context: RequestContext, meta: ToolCallMeta): Promise<ToolResult> {
  const paid = await payWithMppTool(String(input.ref), meta, context, Number(input.maxAmount));
  if (paid.kind === "paid") return { structured: { order: paid.order, receipt: paid.receipt }, meta: paid.meta };
  const { paymentRequired } = paid;
  // Anything but a 402 is the payment provider failing, not a request to pay: paying again would not help.
  if (paymentRequired.httpStatus !== 402) {
    const structured = {
      code: "payment_provider_error" as const,
      message: "The payment could not be processed.",
      hint: "Check the order status (get_order_status) before trying again.",
      retryable: false,
    };
    return { structured, status: paymentRequired.httpStatus, errorCode: "payment_provider_error" };
  }
  const structured = {
    code: "payment_required" as const,
    message: paymentRequired.problem?.detail ?? "Payment is required to pay this order.",
    hint: "Pay the challenge in _meta[\"org.paymentauth/payment-required\"] with a Stripe Shared Payment Token the user approved, then call again with the credential in _meta[\"org.paymentauth/credential\"].",
    retryable: true,
  };
  return { structured, meta: { [MPP_PAYMENT_REQUIRED_META_KEY]: paymentRequired }, status: paymentRequired.httpStatus, errorCode: "payment_required" };
}

async function execute(name: ToolName, input: Record<string, unknown>, context: RequestContext) {
  const key = typeof input.idempotencyKey === "string" ? input.idempotencyKey : context.idempotencyKey;
  const ctx = { ...context, idempotencyKey: key };
  const ref = typeof input.ref === "string" ? input.ref : "";
  if (name === "list_designs") return catalogDesigns();
  if (name === "quote_postcard") return quoteOrder(input);
  if (name === "prepare_postcard") return prepareOrder(input, ctx);
  if (name === "get_order_status") return getOrderView(ref);
  if (name === "get_checkout_link") return createCheckout(ref, ctx);
  if (name === "cancel_order") return cancelOrder(ref, ctx);
  if (name === "upload_photo") {
    const { mode, source } = TOOL_SPECS.upload_photo.inputSchema.parse(input);
    const payload = { mode, source };
    const hash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
    const result = await withIdempotency("upload", key, hash, async () => ({ status: 201, body: await createUpload(payload, ctx) }));
    return result.body;
  }
  throw new AppError("internal_error", `Unhandled tool ${name}.`);
}

export function registerPostcardTools(server: McpServer, context: RequestContext) {
  for (const name of listedToolNames(mppEnabled())) {
    const { title, description, inputSchema, outputSchema, annotations } = TOOL_SPECS[name];
    server.registerTool(name, {
      title, description, outputSchema, annotations,
      // Advertise the full schema, then validate in the handler for the shared problem details.
      inputSchema: { "~standard": { ...inputSchema["~standard"], validate: (input: unknown) => ({ value: input }) } },
      _meta: name === "prepare_postcard" || name === "get_checkout_link" ? ui : undefined,
    }, async (input, extra) => {
      const start = performance.now();
      let status = 200;
      let errorCode: ErrorCode | undefined;
      try {
        await limitTool(name, context, input);
        if (name === "pay_with_mpp") {
          const result = await payWithMpp(parseToolInput(name, input), context, extra?.mcpReq?._meta as ToolCallMeta);
          const content = [{ type: "text" as const, text: JSON.stringify(result.structured) }];
          if (!result.errorCode) return { structuredContent: result.structured, content, _meta: result.meta };
          status = result.status ?? 402;
          errorCode = result.errorCode;
          return { isError: true, structuredContent: result.structured, content, _meta: result.meta };
        }
        const structured = await execute(name, parseToolInput(name, input), context);
        const text = { type: "text" as const, text: JSON.stringify(structured) };
        if (name === "get_checkout_link") return { structuredContent: structured, content: [text], _meta: ui };
        if (name !== "prepare_postcard") return { structuredContent: structured, content: [text] };
        const images = await previewImages(structured as PreparedOrder).catch(() => []);
        return { structuredContent: structured, content: [text, ...images], _meta: ui };
      } catch (error) {
        const { status: errorStatus, details: structured } = publicError(error);
        status = errorStatus;
        errorCode = structured.code;
        return { isError: true, structuredContent: structured, content: [{ type: "text" as const, text: JSON.stringify(structured) }] };
      } finally {
        recordTraffic("scp.mcp.tool", name, start, status, errorCode);
      }
    });
  }

  server.registerResource("Postcard preview", PREVIEW_RESOURCE_URI, { mimeType: resourceMime }, async () => ({
    contents: [{
      uri: PREVIEW_RESOURCE_URI,
      mimeType: resourceMime,
      text: (await readFile(path.join(process.cwd(), "src/agent/ui/postcard-preview.html"), "utf8"))
        .replace("__CHECKOUT_ORIGIN__", () => JSON.stringify(new URL(SITE_URL).origin)),
      _meta: { ui: { prefersBorder: true } },
    }],
  }));
}

import { AppError, type RateLimitBucket, type RequestContext } from "@/server/contracts";
import type { ErrorCode } from "@/core/schemas";
import { clientIp, ipHash } from "@/server/security/ip";
import { rateLimit, rateLimitHeaders } from "@/server/security/ratelimit";
import { problem } from "./problem";
import { recordTraffic } from "./traffic";

const MAX_JSON_BYTES = 128 * 1024;

const rateBuckets = {
  quote: "quote",
  prepare_order: "prepare",
  order_status: "status",
  start_checkout: "checkout",
  cancel_order: "checkout",
  pay_with_mpp: "pay",
  upload_photo: "upload",
  upload_preview: "status",
  measure_message: "quote",
} as const satisfies Record<string, RateLimitBucket>;

export async function apiRoute(
  request: Request,
  operation: keyof typeof rateBuckets,
  handler: (context: RequestContext) => Promise<Response>,
  ref?: string,
) {
  const start = performance.now();
  const bucket = rateBuckets[operation];
  const ip = clientIp(request);
  const context: RequestContext = { ip, surface: "rest", idempotencyKey: request.headers.get("idempotency-key") ?? undefined };
  let headers = new Headers();
  let response: Response;
  let errorCode: ErrorCode | undefined;
  try {
    const perIp = await rateLimit(bucket, ipHash(ip));
    headers = rateLimitHeaders(perIp);
    if (!perIp.ok) throw new AppError("rate_limited", "Too many requests. Retry after the indicated time.", { status: 429, retryable: true });
    if (ref && /^scp_(test|live)_[a-f0-9]{32}$/.test(ref)) {
      const perOrder = await rateLimit(bucket, `order-${ipHash(ref)}`);
      if (!perOrder.ok || perOrder.remaining < perIp.remaining) headers = rateLimitHeaders(perOrder);
      if (!perOrder.ok) throw new AppError("rate_limited", "Too many requests for this order.", { status: 429, retryable: true });
    }
    response = await handler(context);
  } catch (error) {
    response = problem(error);
    errorCode = error instanceof AppError ? error.code : "internal_error";
  }
  for (const [name, value] of headers) response.headers.set(name, value);
  if (!response.headers.has("cache-control")) response.headers.set("Cache-Control", "no-store");
  if (operation !== "measure_message") recordTraffic("scp.rest.request", operation, start, response.status, errorCode);
  return response;
}

export async function boundedBody(request: Request, maxBytes: number, tooLarge: AppError) {
  if (Number(request.headers.get("content-length")) > maxBytes) throw tooLarge;
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(parts, total);
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        throw tooLarge;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function jsonBody(request: Request, maxBytes = MAX_JSON_BYTES, sizeError = new AppError("validation_failed", "Request body is too large.", { status: 413 })) {
  const data = await boundedBody(request, maxBytes, sizeError);
  try {
    return JSON.parse(data.toString("utf8")) as unknown;
  } catch {
    throw new AppError("validation_failed", "Send a valid JSON request body.", { status: 400, field: "body" });
  }
}

export function publicJson(data: unknown) {
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=300" } });
}

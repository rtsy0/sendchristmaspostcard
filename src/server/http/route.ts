import { AppError, type RateLimitBucket, type RequestContext } from "@/server/contracts";
import { clientIp, ipHash } from "@/server/security/ip";
import { rateLimit, rateLimitHeaders } from "@/server/security/ratelimit";
import { problem } from "./problem";

const MAX_JSON_BYTES = 128 * 1024;

export async function apiRoute(
  request: Request,
  bucket: RateLimitBucket,
  handler: (context: RequestContext) => Promise<Response>,
  ref?: string,
) {
  const ip = clientIp(request);
  const context: RequestContext = { ip, surface: "rest", idempotencyKey: request.headers.get("idempotency-key") ?? undefined };
  let headers = new Headers();
  let response: Response;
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
  }
  for (const [name, value] of headers) response.headers.set(name, value);
  if (!response.headers.has("cache-control")) response.headers.set("Cache-Control", "no-store");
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

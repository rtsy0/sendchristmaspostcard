import { headers } from "next/headers";
import { AppError, type RateLimitBucket, type RequestContext } from "@/server/contracts";
import { clientIp, ipHash } from "@/server/security/ip";
import { rateLimit } from "@/server/security/ratelimit";

export async function webContext(bucket: RateLimitBucket, idempotencyKey?: string): Promise<RequestContext> {
  const ip = clientIp(new Request("http://localhost", { headers: await headers() }));
  const limited = await rateLimit(bucket, ipHash(ip));
  if (!limited.ok) throw new AppError("rate_limited", "Too many requests. Try again in a moment.", { status: 429, retryable: true });
  return { ip, idempotencyKey, surface: "web" };
}

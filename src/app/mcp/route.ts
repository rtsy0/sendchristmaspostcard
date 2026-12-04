import { createMcpHandler } from "mcp-handler";
import { registerPostcardTools } from "@/agent/tools";
import { LIMITS } from "@/core/constants";
import { SITE_URL } from "@/lib/site";
import { AppError, type RequestContext } from "@/server/contracts";
import { boundedBody } from "@/server/http/route";
import { clientIp } from "@/server/security/ip";

export const maxDuration = 60;
const maxBytes = Math.ceil(LIMITS.maxUploadBytes / 3) * 4 + 128 * 1024;

async function handler(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(SITE_URL).origin && origin !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const context: RequestContext = { ip: clientIp(request), surface: "mcp", idempotencyKey: request.headers.get("idempotency-key") ?? undefined };
  const handle = createMcpHandler((server) => registerPostcardTools(server, context), {
    serverInfo: { name: "send-christmas-postcard", version: "1.0.0" },
  });
  if (request.method !== "POST") return handle(request);
  try {
    const body = await boundedBody(request, maxBytes, new AppError("validation_failed", "Tool request is too large.", { status: 413 }));
    return handle(new Request(request.url, { method: "POST", headers: request.headers, body: new Uint8Array(body), signal: request.signal }));
  } catch (error) {
    return new Response(null, { status: error instanceof AppError ? error.opts.status ?? 400 : 400 });
  }
}

export { handler as GET, handler as POST, handler as DELETE };

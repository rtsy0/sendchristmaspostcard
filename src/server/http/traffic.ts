import type { ErrorCode } from "@/core/schemas";

export function recordTraffic(
  event: "scp.rest.request" | "scp.mcp.tool",
  operation: string,
  start: number,
  status: number,
  errorCode?: ErrorCode,
) {
  if (process.env.VERCEL !== "1") return;

  // Only log application-defined labels and measurements. Vercel correlates this line to the request.
  const serverError = status >= 500;
  const line = JSON.stringify({
    event,
    operation,
    status,
    outcome: serverError ? "server_error" : status >= 400 ? "client_error" : "success",
    durationMs: Math.round(performance.now() - start),
    errorCode,
  });
  if (serverError) console.error(line);
  else console.info(line);
}

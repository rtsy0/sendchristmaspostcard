import { AppError } from "@/server/contracts";
import { boundedBody } from "./route";

const MAX_WEBHOOK_BYTES = 2 * 1024 * 1024;

export async function readWebhookBody(request: Request) {
  const error = new AppError("validation_failed", "Webhook body is too large.", { status: 413 });
  return (await boundedBody(request, MAX_WEBHOOK_BYTES, error)).toString("utf8");
}

export function webhookResponse(status: number) {
  return Response.json({ accepted: status === 200 }, { status, headers: { "Cache-Control": "no-store" } });
}

export function webhookError(error: unknown) {
  const status = error instanceof AppError ? error.opts.status ?? 500 : 500;
  return webhookResponse(status);
}

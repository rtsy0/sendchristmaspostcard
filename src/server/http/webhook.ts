import { AppError } from "@/server/contracts";

const MAX_WEBHOOK_BYTES = 2 * 1024 * 1024;

export async function readWebhookBody(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_WEBHOOK_BYTES) {
    throw new AppError("validation_failed", "Webhook body is too large.", { status: 413 });
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, length).toString("utf8");
      length += value.length;
      if (length > MAX_WEBHOOK_BYTES) {
        await reader.cancel();
        throw new AppError("validation_failed", "Webhook body is too large.", { status: 413 });
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export function webhookResponse(status: number) {
  return Response.json({ accepted: status === 200 }, { status, headers: { "Cache-Control": "no-store" } });
}

export function webhookError(error: unknown) {
  const status = error instanceof AppError ? error.opts.status ?? 500 : 500;
  return webhookResponse(status);
}

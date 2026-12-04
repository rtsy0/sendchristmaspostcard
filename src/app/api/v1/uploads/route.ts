import { createHash } from "node:crypto";
import { LIMITS } from "@/core/constants";
import type { UploadInput } from "@/core/schemas";
import { AppError } from "@/server/contracts";
import { apiRoute, boundedBody, jsonBody } from "@/server/http/route";
import { withIdempotency } from "@/server/security/idempotency";
import { createUpload } from "@/server/uploads/service";

const sizeError = new AppError("upload_too_large", "The photo exceeds the size limit.", { status: 413 });
export const maxDuration = 60;

async function uploadBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return jsonBody(request, Math.ceil(LIMITS.maxUploadBytes / 3) * 4 + 65536, sizeError);
  }
  const bytes = await boundedBody(request, LIMITS.maxUploadBytes + 65536, sizeError);
  const parts = await new Response(new Uint8Array(bytes), { headers: { "Content-Type": contentType } }).formData().catch(() => {
    throw new AppError("validation_failed", "Send a valid multipart photo upload.", { status: 400, field: "file" });
  });
  const file = parts.get("file");
  if (!(file instanceof File)) throw new AppError("validation_failed", "Supply a photo in the file field.", { status: 400, field: "file" });
  if (file.size > LIMITS.maxUploadBytes) throw sizeError;
  return { mode: parts.get("mode"), source: { type: "base64", data: Buffer.from(await file.arrayBuffer()).toString("base64"), filename: file.name } };
}

export function POST(request: Request) {
  return apiRoute(request, "upload_photo", async (context) => {
    const input = await uploadBody(request);
    const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const result = await withIdempotency("upload", context.idempotencyKey, hash, async () => ({
      status: 201, body: await createUpload(input as UploadInput, context),
    }));
    return Response.json(result.body, { status: result.status });
  });
}

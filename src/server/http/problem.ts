import { z } from "zod";
import { ERROR_CODES } from "@/core/schemas";
import { SITE_URL } from "@/lib/site";
import { AppError } from "@/server/contracts";

export const ProblemSchema = z.object({
  type: z.string().url(), title: z.string(), status: z.number().int(), detail: z.string(),
  code: z.enum(ERROR_CODES), message: z.string(), field: z.string().optional(), hint: z.string().optional(), retryable: z.boolean(),
});

export function problem(error: unknown) {
  const app = error instanceof AppError ? error : new AppError("internal_error", "The request could not be completed.");
  const status = app.opts.status ?? 500;
  return Response.json({
    type: `${SITE_URL}/docs/api.md#${app.code}`, title: app.code.replaceAll("_", " "), status,
    detail: app.message, code: app.code, message: app.message, field: app.opts.field, hint: app.opts.hint,
    retryable: app.opts.retryable ?? status >= 500,
  } satisfies z.infer<typeof ProblemSchema>, {
    status, headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
  });
}

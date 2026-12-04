import { z } from "zod";
import { ERROR_CODES } from "@/core/schemas";
import { SITE_URL } from "@/lib/site";
import { publicError } from "@/core/input-errors";

export const ProblemSchema = z.object({
  type: z.string().url(), title: z.string(), status: z.number().int(), detail: z.string(),
  code: z.enum(ERROR_CODES), message: z.string(), field: z.string().optional(), hint: z.string().optional(), retryable: z.boolean(),
});

export function problem(error: unknown) {
  const { status, details } = publicError(error);
  return Response.json({
    type: `${SITE_URL}/docs/api.md#${details.code}`, title: details.code.replaceAll("_", " "), status,
    detail: details.message, ...details,
  } satisfies z.infer<typeof ProblemSchema>, {
    status, headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
  });
}

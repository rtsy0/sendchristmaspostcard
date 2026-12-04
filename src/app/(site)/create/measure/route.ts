import { z } from "zod";
import { LIMITS } from "@/core/constants";
import { FontIdSchema, FormatSchema, OrientationSchema } from "@/core/schemas";
import { AppError } from "@/server/contracts";
import { apiRoute, jsonBody } from "@/server/http/route";
import { renderer } from "@/server/render";

const Input = z.object({
  message: z.string().max(LIMITS.maxMessageChars), from: z.string().max(LIMITS.maxFromChars).optional(),
  font: FontIdSchema, format: FormatSchema.default("a6"), orientation: OrientationSchema.default("landscape"),
});

export function POST(request: Request) {
  return apiRoute(request, "measure_message", async () => {
    const parsed = Input.safeParse(await jsonBody(request, 4096));
    if (!parsed.success) throw new AppError("validation_failed", "Invalid message layout input.", { status: 400 });
    const { fits, lines, maxLines } = renderer.measureMessage(parsed.data);
    return Response.json({ fits, lines, maxLines });
  });
}

import { z } from "zod";
import { inputError } from "@/core/input-errors";
import { AppError } from "@/server/contracts";
import { apiRoute, boundedBody } from "@/server/http/route";
import { payWithMppHttp } from "@/server/orders/service";

/** Optional body: MPP clients may send none. maxAmount, when sent, caps what this request may charge. */
const PayBody = z.object({ confirm: z.literal(true).optional(), maxAmount: z.number().int().positive().optional() });

async function payBody(request: Request) {
  const raw = await boundedBody(request, 4096, new AppError("validation_failed", "Request body is too large.", { status: 413 }));
  if (!raw.length) return {};
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); }
  catch { throw new AppError("validation_failed", "Send a valid JSON request body.", { status: 400, field: "body" }); }
  const parsed = PayBody.safeParse(json);
  if (!parsed.success) throw inputError(parsed.error.issues[0], "Invalid payment request.");
  return parsed.data;
}

export async function POST(request: Request, { params }: RouteContext<"/api/v1/orders/[ref]/pay">) {
  const { ref } = await params;
  return apiRoute(request, "pay_with_mpp", async (context) => {
    const { maxAmount } = await payBody(request.clone());
    return payWithMppHttp(ref, request, context, maxAmount);
  }, ref);
}

import { ModeSchema } from "@/core/schemas";
import { readWebhookBody, webhookError, webhookResponse } from "@/server/http/webhook";
import { handleStripeEvent } from "@/server/orders/service";

export const maxDuration = 60;

export async function POST(request: Request, { params }: RouteContext<"/api/stripe/webhook/[mode]">) {
  const mode = ModeSchema.safeParse((await params).mode);
  if (!mode.success) return webhookResponse(404);
  const signature = request.headers.get("stripe-signature");
  if (!signature) return webhookResponse(401);
  try {
    await handleStripeEvent(mode.data, await readWebhookBody(request), signature);
    return webhookResponse(200);
  } catch (error) {
    return webhookError(error);
  }
}

import { z } from "zod";
import { PROVIDERS } from "@/core/constants";
import { readWebhookBody, webhookError, webhookResponse } from "@/server/http/webhook";
import { handleFulfilmentEvent } from "@/server/orders/service";

export const maxDuration = 60;
const providerSchema = z.enum(PROVIDERS);

export async function POST(request: Request, { params }: RouteContext<"/api/fulfilment/webhook/[provider]">) {
  const provider = providerSchema.safeParse((await params).provider);
  if (!provider.success) return webhookResponse(404);
  try {
    await handleFulfilmentEvent(provider.data, await readWebhookBody(request), request.headers);
    return webhookResponse(200);
  } catch (error) {
    return webhookError(error);
  }
}

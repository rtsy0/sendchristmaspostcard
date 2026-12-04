import { apiRoute, jsonBody } from "@/server/http/route";
import { quoteOrder } from "@/server/orders/service";
export function POST(request: Request) {
  return apiRoute(request, "quote", async () => Response.json(await quoteOrder(await jsonBody(request))));
}

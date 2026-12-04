import { apiRoute, jsonBody } from "@/server/http/route";
import { prepareOrder } from "@/server/orders/service";
export const maxDuration = 60;
export function POST(request: Request) {
  return apiRoute(request, "prepare_order", async (context) => Response.json(await prepareOrder(await jsonBody(request), context), { status: 201 }));
}

import { apiRoute } from "@/server/http/route";
import { cancelOrder } from "@/server/orders/service";
export async function POST(request: Request, { params }: RouteContext<"/api/v1/orders/[ref]/cancel">) {
  const { ref } = await params;
  return apiRoute(request, "cancel_order", async (context) => Response.json(await cancelOrder(ref, context)), ref);
}

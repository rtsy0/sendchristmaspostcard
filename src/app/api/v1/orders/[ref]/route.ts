import { apiRoute } from "@/server/http/route";
import { getOrderView } from "@/server/orders/service";
export async function GET(request: Request, { params }: RouteContext<"/api/v1/orders/[ref]">) {
  const { ref } = await params;
  return apiRoute(request, "order_status", async () => Response.json(await getOrderView(ref)), ref);
}

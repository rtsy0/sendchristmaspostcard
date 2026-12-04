import { apiRoute } from "@/server/http/route";
import { createCheckout } from "@/server/orders/service";
export async function POST(request: Request, { params }: RouteContext<"/api/v1/orders/[ref]/checkout">) {
  const { ref } = await params;
  return apiRoute(request, "start_checkout", async (context) => Response.json(await createCheckout(ref, context)), ref);
}

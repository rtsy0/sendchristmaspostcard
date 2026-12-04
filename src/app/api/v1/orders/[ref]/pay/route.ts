import { AppError } from "@/server/contracts";
import { apiRoute } from "@/server/http/route";
import { getOrderView } from "@/server/orders/service";
export async function POST(request: Request, { params }: RouteContext<"/api/v1/orders/[ref]/pay">) {
  const { ref } = await params;
  return apiRoute(request, "pay_with_mpp", async () => {
    const order = await getOrderView(ref);
    throw new AppError("mpp_unavailable", "Machine payments are unavailable for this order.", {
      status: 409, hint: order.checkoutUrl ?? "Request a hosted checkout link for the order.",
    });
  }, ref);
}

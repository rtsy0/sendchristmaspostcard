import { readOrder } from "@/server/orders/repo";
import { isAdmin } from "@/server/security/admin";
import { blobStore } from "@/server/storage/blob";

export async function GET(request: Request, { params }: RouteContext<"/admin/photos/[ref]">) {
  if (!isAdmin(request.headers)) return new Response(null, { status: 401 });
  const order = await readOrder((await params).ref);
  const asset = order?.status === "held_for_review" && order.photoKey && await blobStore.getPrivate(order.photoKey);
  if (!asset) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(asset.data), { headers: { "Content-Type": asset.contentType, "Cache-Control": "private, no-store" } });
}

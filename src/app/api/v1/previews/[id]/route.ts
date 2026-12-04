import { getPreview } from "@/server/orders/service";

export async function GET(_request: Request, { params }: RouteContext<"/api/v1/previews/[id]">) {
  const { id } = await params;
  const asset = await getPreview(id);
  if (!asset) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const remaining = Math.max(0, Math.floor((asset.expiresAt.getTime() - Date.now()) / 1000));
  return new Response(new Uint8Array(asset.data), { headers: {
    "Content-Type": asset.contentType,
    "Cache-Control": `private, max-age=${Math.min(3600, remaining)}`,
    "X-Robots-Tag": "noindex, nofollow",
  } });
}

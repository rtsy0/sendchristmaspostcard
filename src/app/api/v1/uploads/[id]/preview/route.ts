import { AppError } from "@/server/contracts";
import { apiRoute } from "@/server/http/route";
import { blobStore } from "@/server/storage/blob";
import { getUpload } from "@/server/uploads/service";
export async function GET(request: Request, { params }: RouteContext<"/api/v1/uploads/[id]/preview">) {
  const { id } = await params;
  return apiRoute(request, "status", async () => {
    const upload = await getUpload(id);
    const asset = upload && await blobStore.getPrivate(upload.blobKey);
    if (!asset || !upload) throw new AppError("unknown_upload", "The photo upload is missing or expired.", { status: 404 });
    const remaining = Math.max(0, Math.floor((upload.expiresAt.getTime() - Date.now()) / 1000));
    return new Response(new Uint8Array(asset.data), { headers: {
      "Content-Type": asset.contentType, "Cache-Control": `private, max-age=${Math.min(3600, remaining)}`, "X-Robots-Tag": "noindex, nofollow",
    } });
  });
}

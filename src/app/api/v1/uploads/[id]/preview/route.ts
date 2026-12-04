import { AppError } from "@/server/contracts";
import { apiRoute } from "@/server/http/route";
import { blobStore } from "@/server/storage/blob";
import { getUpload } from "@/server/uploads/service";
export async function GET(request: Request, { params }: RouteContext<"/api/v1/uploads/[id]/preview">) {
  const { id } = await params;
  return apiRoute(request, "upload_preview", async () => {
    const upload = await getUpload(id);
    const asset = upload && await blobStore.getPrivate(upload.blobKey);
    if (!asset) throw new AppError("unknown_upload", "The photo upload is missing or expired.", { status: 404 });
    return new Response(new Uint8Array(asset.data), { headers: {
      "Content-Type": asset.contentType, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow",
    } });
  });
}

import { apiCatalog, LINKSET_MEDIA_TYPE } from "@/server/seo/discovery";

export function GET() {
  return Response.json(apiCatalog(), { headers: { "Content-Type": LINKSET_MEDIA_TYPE } });
}

import { ardManifest } from "@/server/seo/discovery";

export function GET() {
  return Response.json(ardManifest());
}

import { ardManifest } from "@/server/seo/discovery";

export function GET() {
  return Response.json({ specVersion: "0.9", ...ardManifest() }, { headers: { "Content-Type": "application/ai-catalog+json" } });
}

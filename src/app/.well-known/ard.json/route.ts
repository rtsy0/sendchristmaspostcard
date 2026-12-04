import { connection } from "next/server";
import { ardManifest } from "@/server/seo/discovery";

export async function GET() {
  await connection(); // MPP_ENABLED is read per request, not frozen at build.
  return Response.json(ardManifest());
}

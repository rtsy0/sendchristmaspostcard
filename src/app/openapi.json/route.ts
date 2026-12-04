import { connection } from "next/server";
import { buildOpenApi } from "@/server/http/openapi";
import { publicJson } from "@/server/http/route";
export async function GET() {
  await connection(); // MPP_ENABLED is read per request, not frozen at build.
  return publicJson(buildOpenApi());
}

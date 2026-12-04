import { connection } from "next/server";
import { markdownResponse } from "@/server/seo/responses";

export async function GET() {
  await connection(); // MPP_ENABLED is read per request, not frozen at build.
  return markdownResponse("/docs/api");
}

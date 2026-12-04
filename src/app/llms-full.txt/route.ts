import { connection } from "next/server";
import { llmsText } from "@/server/seo/content";
import { textResponse } from "@/server/seo/responses";

export async function GET() {
  await connection(); // MPP_ENABLED is read per request, not frozen at build.
  return textResponse(llmsText(true));
}

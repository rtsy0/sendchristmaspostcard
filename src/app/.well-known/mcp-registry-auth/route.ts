import { connection } from "next/server";
import { textResponse } from "@/server/seo/responses";

export async function GET() {
  await connection();
  const proof = process.env.MCP_REGISTRY_AUTH;
  return textResponse(proof || "MCP Registry verification is unavailable.\n", "text/plain", {
    status: proof ? 200 : 404,
    headers: { "Cache-Control": "no-store" },
  });
}

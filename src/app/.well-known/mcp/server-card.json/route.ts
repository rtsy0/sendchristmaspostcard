import { connection } from "next/server";
import { listedToolNames, TOOL_SPECS } from "@/agent/tool-specs";
import { BRAND } from "@/core/constants";
import { SITE_URL } from "@/lib/site";
import { DESCRIPTION } from "@/server/seo/site";
import { publicJson } from "@/server/http/route";
import { mppEnabled } from "@/server/payments/mpp";

export async function GET() {
  await connection(); // MPP_ENABLED is read per request, not frozen at build.
  return publicJson({
    name: "com.sendchristmaspostcard/postcards",
    title: BRAND,
    description: DESCRIPTION,
    version: "1.0.1",
    websiteUrl: SITE_URL,
    icons: [{ src: `${SITE_URL}/icon.png`, mimeType: "image/png", sizes: ["512x512"] }],
    serverInfo: { name: "send-christmas-postcard", title: BRAND, version: "1.0.1" },
    protocolVersion: "2025-11-25",
    transport: { type: "streamable-http", url: `${SITE_URL}/mcp` },
    capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
    tools: listedToolNames(mppEnabled()).map((name) => ({ name, description: TOOL_SPECS[name].description })),
    authentication: { type: "none" },
  });
}

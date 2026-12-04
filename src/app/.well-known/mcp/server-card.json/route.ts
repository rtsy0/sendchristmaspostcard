import { connection } from "next/server";
import { listedToolNames, TOOL_SPECS } from "@/agent/tool-specs";
import { BRAND } from "@/core/constants";
import { SITE_URL } from "@/lib/site";
import { MCP_SERVER_VERSION, mcpServerInfo, serviceDescription } from "@/server/seo/site";
import { publicJson } from "@/server/http/route";
import { mppEnabled } from "@/server/payments/mpp";

export async function GET() {
  await connection(); // MPP_ENABLED is read per request, not frozen at build.
  const mpp = mppEnabled();
  return publicJson({
    name: "com.sendchristmaspostcard/postcards",
    title: BRAND,
    description: serviceDescription(mpp),
    version: MCP_SERVER_VERSION,
    websiteUrl: SITE_URL,
    icons: [{ src: `${SITE_URL}/icon.png`, mimeType: "image/png", sizes: ["512x512"] }],
    serverInfo: mcpServerInfo(mpp),
    protocolVersion: "2025-11-25",
    transport: { type: "streamable-http", url: `${SITE_URL}/mcp` },
    capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
    tools: listedToolNames(mpp).map((name) => ({ name, description: TOOL_SPECS[name].description })),
    authentication: { type: "none" },
  });
}

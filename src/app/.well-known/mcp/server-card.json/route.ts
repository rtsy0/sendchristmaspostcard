import { TOOL_NAMES, TOOL_SPECS } from "@/agent/tool-specs";
import { BRAND } from "@/core/constants";
import { SITE_URL } from "@/lib/site";
import { DESCRIPTION } from "@/server/seo/site";
import { publicJson } from "@/server/http/route";

export function GET() {
  return publicJson({
    name: "com.sendchristmaspostcard/postcards",
    title: BRAND,
    description: DESCRIPTION,
    version: "1.0.0",
    websiteUrl: SITE_URL,
    icons: [{ src: `${SITE_URL}/icon.png`, mimeType: "image/png", sizes: ["512x512"] }],
    serverInfo: { name: "send-christmas-postcard", title: BRAND, version: "1.0.0" },
    protocolVersion: "2025-11-25",
    transport: { type: "streamable-http", url: `${SITE_URL}/mcp` },
    capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
    tools: TOOL_NAMES.map((name) => ({ name, description: TOOL_SPECS[name].description })),
    authentication: { type: "none" },
  });
}

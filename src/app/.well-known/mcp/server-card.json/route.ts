import { TOOL_NAMES, TOOL_SPECS } from "@/agent/tool-specs";
import { BRAND } from "@/core/constants";
import { SITE_URL } from "@/lib/site";
import { publicJson } from "@/server/http/route";

export function GET() {
  return publicJson({
    serverInfo: { name: "send-christmas-postcard", title: BRAND, version: "1.0.0" },
    protocolVersion: "2025-11-25",
    transport: { type: "streamable-http", url: `${SITE_URL}/mcp` },
    capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
    tools: TOOL_NAMES.map((name) => ({ name, description: TOOL_SPECS[name].description })),
    authentication: { type: "none" },
  });
}

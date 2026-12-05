import { BRAND, DEFAULT_SITE_URL } from "@/core/constants";

export const CONTACT_EMAIL = "hello@sendchristmaspostcard.com";
export const REPOSITORY_URL = "https://github.com/rtsy0/sendchristmaspostcard";
/**
 * Independent pages that describe this service, for schema.org `sameAs`. List only profiles that exist and
 * that we control or that verify us: the MCP Registry entry proves control of the domain's namespace.
 */
export const PROFILE_URLS = [
  REPOSITORY_URL,
  "https://registry.modelcontextprotocol.io/v0.1/servers/com.sendchristmaspostcard%2Fpostcards/versions/latest",
  "https://glama.ai/mcp/servers/rtsy0/sendchristmaspostcard",
] as const;
export const DESCRIPTION = "Design, print and mail real Christmas postcards worldwide.";

/** The MCP server's version. Equal to `version` in server.json (the MCP Registry entry): bump both together. */
export const MCP_SERVER_VERSION = "1.0.3";

/**
 * DESCRIPTION for runtime surfaces that describe the whole server (MCP serverInfo and server card, agent card, ARD),
 * plus machine payments while MPP_ENABLED is on. Stays within the MCP Registry's 100-character description limit.
 * Static listings (server.json, the ChatGPT plugin, SKILL.md) keep DESCRIPTION, since they cannot follow the flag.
 */
export function serviceDescription(mpp: boolean) {
  return mpp ? `${DESCRIPTION} Agents can pay directly with MPP.` : DESCRIPTION;
}

/** The server's icon, as server.json lists it. MCP clients show it next to the connector (spec 2025-11-25). */
export const MCP_SERVER_ICONS = [{ src: `${DEFAULT_SITE_URL}/icon.png`, mimeType: "image/png", sizes: ["512x512"] }];

/** What the MCP server reports in `initialize`; the server card repeats it. */
export function mcpServerInfo(mpp: boolean) {
  return {
    name: "send-christmas-postcard",
    title: BRAND,
    version: MCP_SERVER_VERSION,
    description: serviceDescription(mpp),
    websiteUrl: DEFAULT_SITE_URL,
    icons: MCP_SERVER_ICONS,
  };
}
export const DISCOVERY_PATHS = {
  openApi: "/openapi.json",
  mcp: "/mcp",
  mcpCard: "/.well-known/mcp/server-card.json",
  agentCard: "/.well-known/agent-card.json",
  apiCatalog: "/.well-known/api-catalog",
  ard: "/.well-known/ard.json",
  aiCatalog: "/.well-known/ai-catalog.json",
  skills: "/.well-known/agent-skills/index.json",
  skill: "/.well-known/agent-skills/send-christmas-postcard/SKILL.md",
  robots: "/robots.txt",
  sitemap: "/sitemap.xml",
} as const;

export const SKILL_NAME = "send-christmas-postcard";
export const SKILL_DESCRIPTION = "Quote, prepare and track printed Christmas postcards with REST or MCP.";

export function publicUrl(path: string) {
  return new URL(path, DEFAULT_SITE_URL).href;
}

export const SITE_NAME = BRAND;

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
export const TEST_CARD = "4242 4242 4242 4242";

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

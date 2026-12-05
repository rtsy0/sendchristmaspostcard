import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getAgentCard } from "@/app/.well-known/agent-card.json/route";
import { GET as getAiCatalog } from "@/app/.well-known/ai-catalog.json/route";
import { GET as getArd } from "@/app/.well-known/ard.json/route";
import { GET as getServerCard } from "@/app/.well-known/mcp/server-card.json/route";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn().mockResolvedValue(undefined),
}));

/** The MCP Registry entry. Static: it is published once per version and cached by directories. */
const registry = JSON.parse(readFileSync("server.json", "utf8"));
const plugin = JSON.parse(readFileSync("plugins/chatgpt/plugin.json", "utf8"));
const REGISTRY_DESCRIPTION_LIMIT = 100; // server.schema.json (2025-12-11): ServerDetail.description maxLength
const mentionsMpp = /\bMPP\b|Machine Payments Protocol|pay_with_mpp/;

type ArdEntry = { identifier: string; description: string; representativeQueries: string[] };
async function ardEntries(get: typeof getArd) {
  const { entries } = await (await get()).json() as { entries: ArdEntry[] };
  const find = (suffix: string) => entries.find(({ identifier }) => identifier.endsWith(suffix))!;
  return { mcp: find(":postcards:mcp"), rest: find(":postcards:rest") };
}

describe("whole-server listings", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the static MCP Registry description neutral about payments and within the registry limit", () => {
    expect(registry.description.length).toBeLessThanOrEqual(REGISTRY_DESCRIPTION_LIMIT);
    expect(registry.description).not.toMatch(mentionsMpp);
  });

  it("reports the server.json version in the server card and its serverInfo", async () => {
    const card = await (await getServerCard()).json();
    expect(card.version).toBe(registry.version);
    expect(card.serverInfo).toMatchObject({ name: "send-christmas-postcard", title: registry.title, version: registry.version });
  });

  it("gives clients the registry's website and icon in serverInfo, so a connector shows our icon", async () => {
    const card = await (await getServerCard()).json();
    expect(card.serverInfo.websiteUrl).toBe(registry.websiteUrl);
    expect(card.serverInfo.icons).toEqual(registry.icons);
    expect(card.icons).toEqual(registry.icons);
  });

  it.each(["false", undefined])("describes the service exactly as the registry does when MPP_ENABLED=%s", async (flag) => {
    vi.stubEnv("MPP_ENABLED", flag);
    const card = await (await getServerCard()).json();
    const agent = await (await getAgentCard()).json();
    expect(card.description).toBe(registry.description);
    expect(card.serverInfo.description).toBe(registry.description);
    expect(agent.description).toBe(registry.description);
    for (const get of [getArd, getAiCatalog]) {
      const { mcp, rest } = await ardEntries(get);
      expect(mcp.description).toBe(registry.description);
      expect(rest.description).not.toMatch(mentionsMpp);
      expect([...mcp.representativeQueries, ...rest.representativeQueries].join("\n")).not.toMatch(mentionsMpp);
    }
  });

  it("adds machine payments to every runtime description when MPP_ENABLED=true", async () => {
    vi.stubEnv("MPP_ENABLED", "true");
    const card = await (await getServerCard()).json();
    const agent = await (await getAgentCard()).json();
    expect(card.description.startsWith(`${registry.description} `)).toBe(true);
    expect(card.description).toMatch(/\bMPP\b/);
    // The card mirrors the registry entry, so it keeps the registry's limit.
    expect(card.description.length).toBeLessThanOrEqual(REGISTRY_DESCRIPTION_LIMIT);
    expect(card.serverInfo.description).toBe(card.description);
    expect(agent.description).toBe(card.description);
    for (const get of [getArd, getAiCatalog]) {
      const { mcp, rest } = await ardEntries(get);
      expect(mcp.description).toBe(card.description);
      expect(rest.description).toMatch(/machine payments \(MPP\)/);
      expect(rest.representativeQueries).toContain("Pay for a prepared postcard order with a Machine Payments Protocol credential.");
    }
  });

  it("keeps MPP out of the ChatGPT plugin's user-facing copy and tells reviewers ChatGPT cannot pay with it", () => {
    const { interface: listing, review } = plugin.extensions["com.openai"];
    const userFacing = [plugin.description, listing.shortDescription, listing.longDescription, ...listing.capabilities].join("\n");
    expect(userFacing).not.toMatch(mentionsMpp);
    expect(review.commerce_description).toContain("pay_with_mpp");
    expect(review.commerce_description).toMatch(/payment always happens on an external Stripe-hosted checkout page/);
  });
});

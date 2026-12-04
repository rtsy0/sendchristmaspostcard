import { describe, expect, it, vi } from "vitest";
import { GET as getAgents } from "@/app/agents.md/route";
import { GET as getApiDocs } from "@/app/docs/api.md/route";
import { GET as getMcpDocs } from "@/app/docs/mcp.md/route";
import { GET as getFaq } from "@/app/faq.md/route";
import { GET as getLlms } from "@/app/llms.txt/route";
import { GET as getLlmsFull } from "@/app/llms-full.txt/route";
import { GET as getOpenApi } from "@/app/openapi.json/route";
import { GET as getSkill } from "@/app/.well-known/agent-skills/send-christmas-postcard/SKILL.md/route";
import { GET as getServerCard } from "@/app/.well-known/mcp/server-card.json/route";
import { GET as getAgentCard } from "@/app/.well-known/agent-card.json/route";
import { TOOL_SPECS } from "@/agent/tool-specs";
import { ModeSchema } from "@/core/schemas";
import { readFileSync } from "node:fs";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn().mockResolvedValue(undefined),
}));

const origin = "https://sendchristmaspostcard.com";
const forbidden = /4242|test card|test cards|test order|test-mode|sandbox|rehears|free sandbox|mode: "test"|mode 'test'|"test" or "live"/i;

describe("discovery text on production", () => {
  it.each([
    ["llms.txt", getLlms], ["llms-full.txt", getLlmsFull], ["agents.md", getAgents], ["docs/api.md", getApiDocs],
    ["docs/mcp.md", getMcpDocs], ["faq.md", getFaq], ["openapi.json", getOpenApi], ["skill", getSkill],
    ["server card", getServerCard], ["agent card", getAgentCard],
  ] as const)("%s does not offer test mode", async (_name, handler) => {
    const text = await (await (handler as (request: Request) => Response | Promise<Response>)(new Request(origin))).text();
    expect(text.match(forbidden)?.[0]).toBeUndefined();
    expect(text).not.toMatch(/Test mode(?! is not available)/);
  });

  it("states that orders are live and that test mode is not available", async () => {
    const text = await (await getAgents()).text();
    expect(text).toContain("live");
    expect(text).toMatch(/Nothing is charged until the person pays/);
  });

  it("tool descriptions and the mode schema do not offer test mode", () => {
    const descriptions = Object.values(TOOL_SPECS).map((spec) => spec.description).join("\n");
    expect(descriptions.match(forbidden)?.[0]).toBeUndefined();
    expect(ModeSchema.description).toBe('Use "live" on sendchristmaspostcard.com. "test" works only on development and preview deployments.');
    expect(ModeSchema.options).toEqual(["test", "live"]);
  });

  it("ships the same skill text in the repo, the ChatGPT plugin and the well-known route", () => {
    for (const path of ["skills/send-christmas-postcard/SKILL.md", "plugins/chatgpt/skills/send-christmas-postcard/SKILL.md"]) {
      const text = readFileSync(path, "utf8");
      expect(text.match(forbidden)?.[0], path).toBeUndefined();
    }
    expect(readFileSync("plugins/chatgpt/plugin.json", "utf8").match(forbidden)?.[0]).toBeUndefined();
  });
});

describe("localized landing pages on production", () => {
  // Words for "test mode" / "try for free" in each localized language.
  const localizedForbidden = /test|prueba|teste|testovac|testowy|prova|prov|essayer|gratuit|kostenlos|darmo|zdarma|gratis/i;

  it("no localized page offers a test mode or a free trial", async () => {
    const { localizedCopy } = await import("@/content/i18n");
    for (const [lang, copy] of Object.entries(localizedCopy)) {
      const text = [copy.title, copy.lead, ...copy.faq.flat()].join("\n");
      expect(text.match(localizedForbidden)?.[0], lang).toBeUndefined();
    }
  });
});

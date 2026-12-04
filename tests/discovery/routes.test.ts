import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getAgentCard } from "@/app/.well-known/agent-card.json/route";
import { GET as getSkills } from "@/app/.well-known/agent-skills/index.json/route";
import { GET as getSkill } from "@/app/.well-known/agent-skills/send-christmas-postcard/SKILL.md/route";
import { GET as getAiCatalog } from "@/app/.well-known/ai-catalog.json/route";
import { GET as getApiCatalog } from "@/app/.well-known/api-catalog/route";
import { GET as getArd } from "@/app/.well-known/ard.json/route";
import { GET as getRegistryAuth } from "@/app/.well-known/mcp-registry-auth/route";
import { GET as getMcptryVerification } from "@/app/.well-known/mcptry-verify.txt/route";
import { GET as getGlamaClaim } from "@/app/.well-known/glama.json/route";
import { GET as getServerCard } from "@/app/.well-known/mcp/server-card.json/route";
import { GET as getAgents } from "@/app/agents.md/route";
import { GET as getAuth } from "@/app/auth.md/route";
import { GET as getApiDocs } from "@/app/docs/api.md/route";
import { GET as getMcpDocs } from "@/app/docs/mcp.md/route";
import { GET as getFaq } from "@/app/faq.md/route";
import { GET as getIndex } from "@/app/index.md/route";
import { GET as getImprint } from "@/app/legal/imprint.md/route";
import { GET as getPrivacy } from "@/app/legal/privacy.md/route";
import { GET as getTerms } from "@/app/legal/terms.md/route";
import { GET as getLlms } from "@/app/llms.txt/route";
import { GET as getLlmsFull } from "@/app/llms-full.txt/route";
import { GET as getPricing } from "@/app/pricing.md/route";
import { GET as getRobots } from "@/app/robots.txt/route";
import { GET as getSitemap } from "@/app/sitemap.xml/route";
import { OWNER } from "@/content/legal";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn().mockResolvedValue(undefined),
}));

const origin = "https://sendchristmaspostcard.com";
function getRoute<T>(get: (request: Request) => T, path: string) {
  return get(new Request(origin + path));
}
const registryPath = "/.well-known/mcp-registry-auth";

describe("discovery routes", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["/llms.txt", "text/plain", getLlms],
    ["/llms-full.txt", "text/plain", getLlmsFull],
    ["/index.md", "text/markdown", getIndex],
    ["/pricing.md", "text/markdown", getPricing],
    ["/auth.md", "text/markdown", getAuth],
    ["/agents.md", "text/markdown", getAgents],
    ["/faq.md", "text/markdown", getFaq],
    ["/legal/imprint.md", "text/markdown", getImprint],
    ["/legal/privacy.md", "text/markdown", getPrivacy],
    ["/legal/terms.md", "text/markdown", getTerms],
    ["/docs/api.md", "text/markdown", getApiDocs],
    ["/docs/mcp.md", "text/markdown", getMcpDocs],
    ["/robots.txt", "text/plain", getRobots],
    ["/sitemap.xml", "application/xml", getSitemap],
    ["/.well-known/agent-card.json", "application/json", getAgentCard],
    ["/.well-known/api-catalog", "application/linkset+json", getApiCatalog],
    ["/.well-known/ard.json", "application/json", getArd],
    ["/.well-known/ai-catalog.json", "application/ai-catalog+json", getAiCatalog],
    ["/.well-known/agent-skills/index.json", "application/json", getSkills],
    ["/.well-known/agent-skills/send-christmas-postcard/SKILL.md", "text/markdown", getSkill],
  ] as const)("%s serves %s", async (path, mediaType, get) => {
    const response = await getRoute(get as (request: Request) => Response | Promise<Response>, path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")?.split(";")[0]).toBe(mediaType);
    if (mediaType === "text/markdown") expect(response.headers.get("vary")).toContain("Accept");
    expect(await response.text()).not.toBe("");
  });

  it("discloses each printing processor with its destinations and the exact moderation fields in the privacy notice", async () => {
    const privacy = await getRoute(getPrivacy, "/legal/privacy.md").text();
    expect(privacy).toMatch(/\*\*print\.one\*\*.*printing and posting/i);
    expect(privacy).toMatch(/\*\*Lob\*\*.*cards to the United States\): the USA/i);
    expect(privacy).toMatch(/\*\*Stannp\*\*.*cards to the United Kingdom\): the United Kingdom/i);
    expect(privacy).toMatch(/\*\*OpenAI\*\*.*message text, the from line and any photo.*never sends recipient names or addresses/i);
    expect(privacy).toContain(`${OWNER.legalName}, registered in Poland's business register (CEIDG), tax ID (NIP) ${OWNER.nip}`);
    expect(privacy).not.toContain("[[OWNER");
    expect(privacy).toMatch(/\*\*Vercel\*\*.*hosting, file storage and visit statistics/i);
    expect(privacy).toMatch(/Vercel Web Analytics.*without third-party cookies.*aggregated totals/i);
  });

  it("publishes the REST and MCP entry points and says orders are live", async () => {
    const body = await (await getRoute(getLlms, "/llms.txt")).text();
    expect(body).toContain(origin + "/openapi.json");
    expect(body).toContain(origin + "/mcp");
    expect(body).toContain("Test mode is not available");
    expect(body).not.toContain("4242");
  });

  it("describes Christmas pricing and one per-supplier cutoff table", async () => {
    const pricing = await getRoute(getPricing, "/pricing.md").text();
    // Each destination in the currency an order to it alone is charged in.
    expect(pricing).toMatch(/\| United States \| \$3\.49 \| USD \| €3\.49 in an order that also has cards to other countries \|/);
    expect(pricing).toMatch(/\| United Kingdom \| £2\.99 \| GBP \| €3\.25 in an order that also has cards to other countries \|/);
    expect(pricing).toMatch(/\| Europe \| €3\.25 \| EUR \|/);
    expect(pricing).toMatch(/\| Rest of the world \| €3\.49 \| EUR \|/);
    expect(pricing).not.toMatch(/\d[.,]00\b/);
    expect(pricing).toMatch(/\| United States \| 2026-12-11 \| 5–7 \| the US \|/);
    expect(pricing).toMatch(/\| United Kingdom \| 2026-12-16 \| 3–5 \| the UK \|/);
    expect(pricing).toMatch(/\| Belgium, Luxembourg, Germany & Ireland \| 2026-12-16 \| 2–4 \| the Netherlands \|/);
    // The US and the UK appear once each: never also under a print.one row.
    expect(pricing.match(/United States/g)).toHaveLength(3); // the price row, the cutoff row and the supplier sentence
    expect(pricing).not.toMatch(/Local route/);
    expect(pricing).toContain("23:59 Europe/Warsaw");
  });

  it("allows crawlers and expresses the desired content use", async () => {
    const body = await getRoute(getRobots, "/robots.txt").text();
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Allow: /");
    expect(body).toContain("Content-Signal: search=yes, ai-input=yes, ai-train=no");
    expect(body).toContain("Sitemap: " + origin + "/sitemap.xml");
  });

  it("advertises a named postcard agent with skills and an HTTPS URL", async () => {
    const card = await (await getRoute(getAgentCard, "/.well-known/agent-card.json")).json();
    expect(card).toMatchObject({
      name: "Send Christmas Postcard",
      description: expect.stringMatching(/postcards/i),
      skills: expect.arrayContaining([expect.objectContaining({ id: "send_christmas_postcard" })]),
      url: origin + "/mcp",
    });
  });

  it("provides an RFC 9727 linkset with endpoint bookmarks and an OpenAPI description", async () => {
    const response = getRoute(getApiCatalog, "/.well-known/api-catalog");
    expect(response.headers.get("content-type")).toContain('profile="https://www.rfc-editor.org/info/rfc9727"');
    const catalog = await response.json();
    expect(catalog.linkset).toEqual(expect.arrayContaining([
      {
        anchor: origin + "/.well-known/api-catalog",
        item: expect.arrayContaining([{ href: origin + "/api/v1/designs" }, { href: origin + "/mcp" }]),
      },
      expect.objectContaining({
        anchor: origin + "/api/v1/designs",
        "service-desc": expect.arrayContaining([expect.objectContaining({ href: origin + "/openapi.json" })]),
      }),
    ]));
    for (const { anchor, ...relations } of catalog.linkset) {
      expect(new URL(anchor).protocol).toBe("https:");
      for (const targets of Object.values(relations) as Array<Array<{ href: string }>>) {
        expect(Array.isArray(targets)).toBe(true);
        for (const target of targets) expect(new URL(target.href).protocol).toBe("https:");
      }
    }
  });

  it("publishes the digest of the bytes served by the SKILL.md route", async () => {
    const index = await getRoute(getSkills, "/.well-known/agent-skills/index.json").json();
    const [skill] = index.skills;
    const body = await getRoute(getSkill, skill.url).text();
    expect(body).toContain("name: send-christmas-postcard");
    expect(skill.digest).toBe("sha256:" + createHash("sha256").update(body).digest("hex"));
  });

  it("returns the configured registry proof or 404 when unset", async () => {
    vi.stubEnv("MCP_REGISTRY_AUTH", "v=MCPv1; k=ed25519; p=fixture");
    const configured = await getRoute(getRegistryAuth, registryPath);
    expect(configured.status).toBe(200);
    expect(configured.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(await configured.text()).toBe("v=MCPv1; k=ed25519; p=fixture");

    vi.stubEnv("MCP_REGISTRY_AUTH", undefined);
    expect((await getRoute(getRegistryAuth, registryPath)).status).toBe(404);
  });

  it("serves the exact mcptry domain verification line as plain text", async () => {
    const response = getRoute(getMcptryVerification, "/.well-known/mcptry-verify.txt");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe("mcptry-verify=O5pdgJNg1jmoIfrxifQE38S-iP4kP801\n");
  });

  it.each([
    ["false", false],
    [undefined, false],
    ["true", true],
  ] as const)("lists pay_with_mpp in the server card and ARD only when MPP_ENABLED=%s", async (flag, listed) => {
    vi.stubEnv("MPP_ENABLED", flag);
    const card = await (await getServerCard()).json();
    const names = card.tools.map(({ name }: { name: string }) => name);
    expect(names).toEqual(expect.arrayContaining(["prepare_postcard", "get_checkout_link", "cancel_order"]));
    expect(names.includes("pay_with_mpp")).toBe(listed);
    for (const get of [getArd, getAiCatalog]) {
      const { entries } = await (await getRoute(get, "/.well-known/ard.json")).json();
      const mcp = entries.find(({ identifier }: { identifier: string }) => identifier.endsWith("postcards:mcp"));
      expect(mcp.capabilities).toContain("prepare_postcard");
      expect(mcp.capabilities.includes("pay_with_mpp")).toBe(listed);
    }
  });

  it("uses ARD identifiers that match the urn:air pattern", async () => {
    for (const get of [getArd, getAiCatalog]) {
      const { entries } = await (await getRoute(get, "/.well-known/ard.json")).json();
      expect(entries.length).toBeGreaterThan(0);
      for (const { identifier } of entries) expect(identifier).toMatch(/^urn:air:[a-zA-Z0-9.-]+(:[a-zA-Z0-9._-]+)+$/);
    }
  });

  it("serves the Glama connector claim file", async () => {
    const response = getGlamaClaim();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      $schema: "https://glama.ai/mcp/schemas/connector.json",
      claim: "glama_claim_RWmnZqPMgGS7BKvo8qzfV72yITGEjzHa",
    });
  });
});

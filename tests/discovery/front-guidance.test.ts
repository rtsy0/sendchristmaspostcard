import { describe, expect, it } from "vitest";
import { TOOL_SPECS } from "@/agent/tool-specs";
import { agentsGuide } from "@/content/agents";
import { PHOTO_SAFE_MARGIN_PX } from "@/core/photo-size";
import { CARD_SIZE } from "@/lib/display";
import { CUSTOM_ART_GUIDANCE, FRONT_CHOICE } from "@/lib/front-guidance";
import { buildOpenApi } from "@/server/http/openapi";
import { SKILL_MARKDOWN, llmsText, pageMarkdown } from "@/server/seo/content";

// A tester's agent only offered the ready-made designs, and agents that drew a front did not know the card's size.
// The MCP server instructions are checked in tests/mcp/tools.test.ts.
type Surface = [name: string, text: () => string];
const guides: Surface[] = [
  ["/agents page", () => agentsGuide],
  ["/agents.md twin", () => pageMarkdown("/agents")],
  ["llms.txt", () => llmsText()],
  ["llms-full.txt", () => llmsText(true)],
  ["published SKILL.md", () => SKILL_MARKDOWN],
];

describe("front guidance for agents", () => {
  it.each<Surface>([["list_designs tool (MCP and WebMCP)", () => TOOL_SPECS.list_designs.description], ...guides])("%s offers both kinds of front", (_surface, text) => {
    expect(text()).toContain(FRONT_CHOICE);
  });

  it.each<Surface>([
    ["upload_photo tool (MCP and WebMCP)", () => TOOL_SPECS.upload_photo.description],
    ["OpenAPI upload operation", () => buildOpenApi().paths["/api/v1/uploads"].post.description],
    ...guides,
  ])("%s says how to make a front image that prints well", (_surface, text) => {
    expect(text()).toContain(CUSTOM_ART_GUIDANCE);
  });

  it("offers ready-made designs and custom fronts the agent can make", () => {
    expect(FRONT_CHOICE).toMatch(/ready-made design/);
    expect(FRONT_CHOICE).toMatch(/own photo/);
    expect(FRONT_CHOICE).toMatch(/image you create/);
  });

  it("gives the card size, both canvas sizes and the safe margin", () => {
    expect(CUSTOM_ART_GUIDANCE).toContain(CARD_SIZE);
    expect(CUSTOM_ART_GUIDANCE).toContain("1819 × 1311 px landscape");
    expect(CUSTOM_ART_GUIDANCE).toContain("1311 × 1819 px portrait");
    expect(CUSTOM_ART_GUIDANCE).toContain(`at least ${PHOTO_SAFE_MARGIN_PX} px from every edge`);
  });

  it("is told when to use upload_photo for a custom front, not only for a photo", () => {
    expect(TOOL_SPECS.upload_photo.description).toMatch(/^Use for a custom front/);
    expect(TOOL_SPECS.list_designs.description).not.toMatch(/Use first/);
  });
});

import { describe, expect, it } from "vitest";
import { TOOL_SPECS } from "@/agent/tool-specs";
import { agentsGuide } from "@/content/agents";
import { PHOTO_SIZE_GUIDANCE } from "@/core/photo-size";
import { buildOpenApi } from "@/server/http/openapi";
import { SKILL_MARKDOWN, llmsText, pageMarkdown } from "@/server/seo/content";

// Agents had to regenerate a photo after seeing a cropped preview: every surface that offers a photo upload states the ideal size.
describe("photo size guidance for agents", () => {
  it.each([
    ["upload_photo tool (MCP and WebMCP)", () => TOOL_SPECS.upload_photo.description],
    ["OpenAPI upload operation", () => buildOpenApi().paths["/api/v1/uploads"].post.description],
    ["/agents page", () => agentsGuide],
    ["/agents.md twin", () => pageMarkdown("/agents")],
    ["llms.txt", () => llmsText()],
    ["llms-full.txt", () => llmsText(true)],
    ["published SKILL.md", () => SKILL_MARKDOWN],
  ])("%s states it", (_surface, text) => {
    expect(text()).toContain(PHOTO_SIZE_GUIDANCE);
  });

  it("says a photo front has no frame or caption unless asked for", () => {
    for (const text of [llmsText(), SKILL_MARKDOWN]) {
      expect(text).toMatch(/no frame or caption unless/);
    }
  });
});

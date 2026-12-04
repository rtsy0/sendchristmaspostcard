import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SKILL_MARKDOWN } from "@/server/seo/content";

// The repo copy lets `npx skills add rtsy0/sendchristmaspostcard` (skills.sh) find the skill.
// Regenerate: npx tsx -e 'import {SKILL_MARKDOWN} from "./src/server/seo/content"; require("fs").writeFileSync("skills/send-christmas-postcard/SKILL.md", SKILL_MARKDOWN)'
describe("repo SKILL.md", () => {
  it("matches the skill served at /.well-known/agent-skills", () => {
    const file = readFileSync(join(process.cwd(), "skills/send-christmas-postcard/SKILL.md"), "utf8");
    expect(file).toBe(SKILL_MARKDOWN);
  });

  it("is the same skill bundled in the ChatGPT plugin package", () => {
    const bundled = readFileSync(join(process.cwd(), "plugins/chatgpt/skills/send-christmas-postcard/SKILL.md"), "utf8");
    expect(bundled).toBe(SKILL_MARKDOWN);
  });
});

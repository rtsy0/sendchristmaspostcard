import { SKILL_MARKDOWN } from "@/server/seo/content";
import { textResponse } from "@/server/seo/responses";

export function GET() {
  return textResponse(SKILL_MARKDOWN, "text/markdown", { headers: { Vary: "Accept" } });
}

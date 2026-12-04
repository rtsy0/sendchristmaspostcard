import { markdownResponse } from "@/server/seo/responses";

export function GET() {
  return markdownResponse("/legal/imprint");
}

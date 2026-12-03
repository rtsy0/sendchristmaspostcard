import { llmsText } from "@/server/seo/content";
import { textResponse } from "@/server/seo/responses";

export function GET() {
  return textResponse(llmsText(true));
}

import { robotsText } from "@/server/seo/discovery";
import { textResponse } from "@/server/seo/responses";

export function GET() {
  return textResponse(robotsText());
}

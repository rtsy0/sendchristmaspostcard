import { googleFeedXml } from "@/server/seo/feeds";
import { textResponse } from "@/server/seo/responses";

/** Google Merchant Center product feed, USD prices. */
export function GET() {
  return textResponse(googleFeedXml("USD"), "application/xml");
}

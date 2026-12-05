import { googleFeedXml } from "@/server/seo/feeds";
import { textResponse } from "@/server/seo/responses";

/** Google Merchant Center product feed, GBP prices. */
export function GET() {
  return textResponse(googleFeedXml("GBP"), "application/xml");
}

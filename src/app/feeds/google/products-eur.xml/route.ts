import { googleFeedXml } from "@/server/seo/feeds";
import { textResponse } from "@/server/seo/responses";

/** Google Merchant Center product feed, EUR prices. */
export function GET() {
  return textResponse(googleFeedXml("EUR"), "application/xml");
}

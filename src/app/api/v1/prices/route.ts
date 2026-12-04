import { catalogPrices } from "@/server/http/catalog";
import { publicJson } from "@/server/http/route";
export const GET = () => publicJson(catalogPrices());

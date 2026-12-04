import { catalogCutoffs } from "@/server/http/catalog";
import { publicJson } from "@/server/http/route";
export const GET = () => publicJson(catalogCutoffs());

import { catalogDesigns } from "@/server/http/catalog";
import { publicJson } from "@/server/http/route";
export const GET = () => publicJson(catalogDesigns());

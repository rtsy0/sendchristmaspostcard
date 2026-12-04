import { buildOpenApi } from "@/server/http/openapi";
import { publicJson } from "@/server/http/route";
export const GET = () => publicJson(buildOpenApi());

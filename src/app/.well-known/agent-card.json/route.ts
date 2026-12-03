import { agentCard } from "@/server/seo/discovery";

export function GET() {
  return Response.json(agentCard());
}

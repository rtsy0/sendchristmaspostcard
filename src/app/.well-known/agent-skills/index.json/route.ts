import { skillsIndex } from "@/server/seo/discovery";

export function GET() {
  return Response.json(skillsIndex());
}

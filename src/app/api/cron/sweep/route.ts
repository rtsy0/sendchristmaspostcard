import { timingSafeEqual } from "node:crypto";
import { sweep } from "@/server/orders/service";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) return new Response(null, { status: 401 });
  return Response.json(await sweep(new Date()), { headers: { "Cache-Control": "no-store" } });
}

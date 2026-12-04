import { describe, expect, it } from "vitest";
import { GET as apiNotFound } from "@/app/api/[...path]/route";

describe("agent quick wins", () => {
  it("unknown API paths return problem+json 404, not HTML", async () => {
    const res = await apiNotFound(new Request("https://sendchristmaspostcard.com/api/v1/nope"));
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const body = await res.json();
    expect(body.hint).toContain("/openapi.json");
  });
});

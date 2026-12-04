import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as status } from "@/app/api/v1/orders/[ref]/route";
import { POST as quote } from "@/app/api/v1/quotes/route";
import { DELETE, GET, POST } from "@/app/mcp/route";

vi.mock("@/server/security/ratelimit", async (original) => ({
  ...await original<typeof import("@/server/security/ratelimit")>(),
  rateLimit: async () => ({ ok: true, limit: 50, remaining: 49, resetSeconds: 30 }),
}));

beforeEach(() => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("IP_HASH_SALT", "observability-test-fixture");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("logs dynamic REST operations using fixed names and no private request data", async () => {
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  const origin = "http://localhost:3000";
  const quoted = await quote(new Request(`${origin}/api/v1/quotes?token=private-query`, {
    method: "POST",
    headers: { "Idempotency-Key": "private-key" },
    body: JSON.stringify({ countries: ["DE"], currency: "EUR" }),
  }));
  const missing = await status(new Request(`${origin}/api/v1/orders/private-ref`), {
    params: Promise.resolve({ ref: "private-ref" }),
  });
  expect([quoted.status, missing.status]).toEqual([200, 404]);
  expect(info.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
    { event: "scp.rest.request", operation: "quote", status: 200, outcome: "success", durationMs: expect.any(Number) },
    { event: "scp.rest.request", operation: "order_status", status: 404, outcome: "client_error", errorCode: "order_not_found", durationMs: expect.any(Number) },
  ]);
});

it("marks unexpected failures as errors without logging the exception", async () => {
  vi.stubEnv("IP_HASH_SALT", "");
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await quote(new Request("http://localhost:3000/api/v1/quotes", { method: "POST" }));
  expect(response.status).toBe(500);
  expect(error.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
    { event: "scp.rest.request", operation: "quote", status: 500, outcome: "server_error", errorCode: "internal_error", durationMs: expect.any(Number) },
  ]);
});

it("records MCP tool outcomes apart from HTTP status and discovery requests", async () => {
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  const client = new Client({ name: "observability-test", version: "1" });
  const fetchRoute: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    return request.method === "POST" ? POST(request) : request.method === "GET" ? GET(request) : DELETE(request);
  };
  await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost:3000/mcp"), { fetch: fetchRoute }));
  try {
    await client.listTools();
    expect((await client.callTool({ name: "list_designs", arguments: {} })).isError).not.toBe(true);
    const missing = await client.request({ method: "tools/call", params: {
      name: "get_order_status", arguments: { ref: "private-ref" },
    } }, CallToolResultSchema);
    expect(missing.isError).toBe(true);
    expect(info.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
      { event: "scp.mcp.tool", operation: "list_designs", status: 200, outcome: "success", durationMs: expect.any(Number) },
      { event: "scp.mcp.tool", operation: "get_order_status", status: 404, outcome: "client_error", errorCode: "order_not_found", durationMs: expect.any(Number) },
    ]);
  } finally {
    await client.close();
  }
});

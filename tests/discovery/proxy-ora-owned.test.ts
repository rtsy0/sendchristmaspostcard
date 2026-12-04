import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// ora Agent Front in Autopilot can answer any path with its own (possibly stale) copy. These stubs stand in for it.
const agentFront = vi.hoisted(() => ({
  handleAgentFront: vi.fn(async () => new Response("ora copy", { headers: { "x-ora-served": "1" } })),
  reportAgentFront: vi.fn(),
}));

vi.mock("@/agent-front", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/agent-front")>()),
  ...agentFront,
}));

const { proxy } = await import("@/proxy");
const origin = "https://sendchristmaspostcard.com";
const event = { waitUntil: () => undefined } as unknown as NextFetchEvent;

afterEach(() => vi.clearAllMocks());

describe("ora never answers for this app's own content", () => {
  it.each([
    "/llms.txt",
    "/llms-full.txt",
    "/agents.md",
    "/openapi.json",
    "/robots.txt",
    "/.well-known/ai-catalog.json",
    "/.well-known/mcp/server-card.json",
    "/pricing.md",
    "/",
  ])("GET %s comes from the app and is still reported to ora", async (path) => {
    const response = await proxy(new NextRequest(origin + path, { headers: { accept: "text/plain" } }), event);
    expect(response.headers.get("x-ora-served")).toBeNull();
    expect(agentFront.handleAgentFront).not.toHaveBeenCalled();
    expect(agentFront.reportAgentFront).toHaveBeenCalledTimes(1);
  });

  it.each(["/mcp", "/mcp/"])("POST %s reaches our MCP server", async (path) => {
    const response = await proxy(new NextRequest(origin + path, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }), event);
    expect(response.headers.get("x-ora-served")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(agentFront.handleAgentFront).not.toHaveBeenCalled();
  });

  it.each(["/admin/notes.md", `/o/scp_live_${"a".repeat(32)}`])("tells ora nothing about the private path %s", async (path) => {
    await proxy(new NextRequest(origin + path), event);
    expect(agentFront.handleAgentFront).not.toHaveBeenCalled();
    expect(agentFront.reportAgentFront).not.toHaveBeenCalled();
  });

  it.each(["/ask", "/.well-known/poppy.json", "/__ora/status"])("leaves ora's own path %s to ora", async (path) => {
    const response = await proxy(new NextRequest(origin + path), event);
    expect(agentFront.handleAgentFront).toHaveBeenCalledTimes(1);
    expect(response.headers.get("x-ora-served")).toBe("1");
  });
});

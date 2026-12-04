import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const endpoint = new URL("/mcp", process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3103}`);
// pay_with_mpp is only listed while machine payments are enabled on the server under test.
const mpp = process.env.MPP_ENABLED === "true";
const toolCount = mpp ? 8 : 7;

test("lists tools and reads the preview app from the production server", async () => {
  const client = new Client({ name: "postcard-production-smoke", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  try {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(toolCount);
    expect(tools.some(({ name }) => name === "pay_with_mpp")).toBe(mpp);
    expect(tools.find(({ name }) => name === "prepare_postcard")?._meta).toMatchObject({ ui: { resourceUri: "ui://postcard-preview" } });
    const { contents } = await client.readResource({ uri: "ui://postcard-preview" });
    expect(contents[0].mimeType).toBe("text/html;profile=mcp-app");
  } finally { await client.close(); }
});

type BrowserTool = { name: string; annotations: object; execute(input: unknown): Promise<unknown> };

test("registers WebMCP tools and routes a quote through the same HTTP API", async ({ page }) => {
  await page.addInitScript(() => {
    const tools = new Map<string, BrowserTool>();
    Object.defineProperty(window, "postcardTools", { value: tools });
    Object.defineProperty(document, "modelContext", { value: { registerTool(tool: BrowserTool) { tools.set(tool.name, tool); } } });
  });
  await page.route("**/api/v1/quotes", async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ countries: ["DE"] });
    expect(body).not.toHaveProperty("currency");
    await route.fulfill({ json: { total: { currency: "EUR", amount: 325 } } });
  });
  await page.goto("/");
  await page.waitForFunction((count) => (window as unknown as { postcardTools?: Map<string, BrowserTool> }).postcardTools?.size === count, toolCount);
  const result = await page.evaluate(async () => {
    const tools = (window as unknown as { postcardTools: Map<string, BrowserTool> }).postcardTools;
    return {
      annotation: tools.get("prepare_postcard")?.annotations,
      quotation: await tools.get("quote_postcard")?.execute({ countries: ["DE"] }),
    };
  });
  expect(result.annotation).toMatchObject({ consequentialHint: true });
  expect(result.quotation).toMatchObject({ isError: false, structuredContent: { total: { amount: 325 } } });
});

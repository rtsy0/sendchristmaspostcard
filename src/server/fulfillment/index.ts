/**
 * Fulfilment provider selection.
 * - test: print.one with PRINTONE_TEST_API_KEY when set (never prints), otherwise the in-memory mock.
 * - live: print.one with PRINTONE_LIVE_API_KEY, only when LIVE_MODE_ENABLED=true; else live_mode_unavailable.
 * The print.one adapter needs `readBlob` (the private blob store) to upload print files; wire it as
 *   getFulfilmentProvider(mode, { readBlob: async (k) => (await blobStore.getPrivate(k))!.data })
 */
import type { Format, Mode } from "@/core/constants";
import { AppError, type FulfilmentProvider } from "@/server/contracts";
import { createMockProvider, type MockProvider } from "./mock";
import { createPrintOneProvider } from "./printone";

export { createMockProvider } from "./mock";
export { createPrintOneProvider, createPrintoneWebhookHandler, printoneWebhookHandler, mapPrintOneStatus } from "./printone";

export interface FulfilmentDeps {
  readBlob?: (key: string) => Promise<Buffer>;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
}

let mockSingleton: MockProvider | null = null;

export function getFulfilmentProvider(mode: Mode, deps: FulfilmentDeps = {}): FulfilmentProvider {
  const env = deps.env ?? process.env;
  if (mode === "live") {
    const key = env.PRINTONE_LIVE_API_KEY;
    if (env.LIVE_MODE_ENABLED !== "true" || !key) {
      throw new AppError("live_mode_unavailable", "Live printing is not enabled yet.", {
        status: 503,
        hint: 'Use mode "test" for now.',
      });
    }
    return printone(mode, key, deps, env);
  }
  const testKey = env.PRINTONE_TEST_API_KEY;
  if (testKey) return printone(mode, testKey, deps, env);
  mockSingleton ??= createMockProvider();
  return mockSingleton;
}

function printone(mode: Mode, apiKey: string, deps: FulfilmentDeps, env: Record<string, string | undefined>): FulfilmentProvider {
  if (!deps.readBlob) {
    throw new AppError("fulfilment_error", "print.one provider needs a blob reader (deps.readBlob).", { retryable: false });
  }
  const templateIds: Partial<Record<Format, string>> = {};
  if (env.PRINTONE_TEMPLATE_A6) templateIds.a6 = env.PRINTONE_TEMPLATE_A6;
  if (env.PRINTONE_TEMPLATE_SQ15) templateIds.square = env.PRINTONE_TEMPLATE_SQ15;
  return createPrintOneProvider({
    apiKey,
    mode,
    readBlob: deps.readBlob,
    fetch: deps.fetch,
    templateIds,
    finish: env.PRINTONE_FINISH === "MATTE" ? "MATTE" : "GLOSSY",
  });
}

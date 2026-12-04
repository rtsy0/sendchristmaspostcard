/**
 * Fulfilment provider selection.
 * Selects the persisted recipient route, defaulting to print.one for existing callers.
 * Configured adapters read print files through the private blob reader.
 */
import type { Format, Mode, ProviderName } from "@/core/constants";
import { AppError } from "@/server/contracts";
import type { TrackedFulfilmentProvider } from "./submission";
import { lobApiKey, providerConfigured, stannpSettings } from "./config";
import { createLobProvider } from "./lob";
import { createMockProvider, type MockProvider } from "./mock";
import { createPrintOneProvider } from "./printone";
import { createStannpProvider } from "./stannp";

export { createMockProvider } from "./mock";
export { createPrintOneProvider, createPrintoneWebhookHandler, printoneWebhookHandler, mapPrintOneStatus } from "./printone";

export interface FulfilmentDeps {
  provider?: ProviderName;
  existingOrder?: boolean;
  legacyTestOrder?: boolean;
  readBlob?: (key: string) => Promise<Buffer>;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
}

let mockSingleton: MockProvider | null = null;

export function getFulfilmentProvider(mode: Mode, {
  provider = "printone", existingOrder = false, legacyTestOrder = false, env = process.env, readBlob, fetch: fetchImpl,
}: FulfilmentDeps = {}): TrackedFulfilmentProvider {
  // A test slot does not attest a key's mode. Keep the retired key for reconciliation only.
  const printoneKey = mode === "live" ? env.PRINTONE_LIVE_API_KEY
    : legacyTestOrder ? env.PRINTONE_TEST_API_KEY : undefined;
  const configured = provider === "printone" ? Boolean(printoneKey) : providerConfigured(provider, mode, env);
  if (mode === "live" && ((!existingOrder && env.LIVE_MODE_ENABLED !== "true") || !configured)) {
    throw new AppError("live_mode_unavailable", "Live printing is not enabled for this route.", {
      status: 503,
      hint: 'Use mode "test" for now.',
    });
  }
  if (!configured) {
    mockSingleton ??= createMockProvider();
    return mockSingleton;
  }
  if (!readBlob) {
    throw new AppError("fulfilment_error", "Fulfilment provider needs a blob reader (deps.readBlob).", { retryable: false });
  }
  if (provider === "lob") {
    return createLobProvider({ apiKey: lobApiKey(mode, env), readBlob, fetchImpl });
  }
  if (provider === "stannp") {
    return createStannpProvider({ ...stannpSettings(mode, env), readBlob, fetchImpl });
  }
  const templateIds: Partial<Record<Format, string>> = {};
  if (env.PRINTONE_TEMPLATE_A6) templateIds.a6 = env.PRINTONE_TEMPLATE_A6;
  if (env.PRINTONE_TEMPLATE_SQ15) templateIds.square = env.PRINTONE_TEMPLATE_SQ15;
  return createPrintOneProvider({
    apiKey: printoneKey!,
    mode,
    readBlob,
    fetch: fetchImpl,
    templateIds,
    finish: env.PRINTONE_FINISH === "MATTE" ? "MATTE" : "GLOSSY",
  });
}

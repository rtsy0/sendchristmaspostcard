/**
 * Fulfilment provider selection.
 * Selects the persisted recipient route, defaulting to print.one for existing callers.
 * Configured adapters read print files through the private blob reader.
 */
import type { Mode, ProviderName } from "@/core/constants";
import { AppError } from "@/server/contracts";
import type { TrackedFulfilmentProvider } from "./submission";
import { lobApiKey, printoneCampaignIds, providerConfigured, stannpSettings } from "./config";
import { createLobProvider } from "./lob";
import { createMockProvider, type MockProvider } from "./mock";
import { createPrintOneProvider } from "./printone";
import { createStannpProvider } from "./stannp";
import { SITE_URL } from "@/lib/site";

export { createMockProvider } from "./mock";
export { createPrintOneProvider, createPrintoneWebhookHandler, printoneWebhookHandler, mapPrintOneStatus } from "./printone";

export interface FulfilmentDeps {
  provider?: ProviderName;
  existingOrder?: boolean;
  /**
   * A test order that was once dispatched to print.one with the retired test key. It now resolves to the
   * mock like every test order, which the worker reports as "provider unavailable" instead of guessing.
   */
  legacyTestOrder?: boolean;
  readBlob?: (key: string) => Promise<Buffer>;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
}

let mockSingleton: MockProvider | null = null;

export function getFulfilmentProvider(mode: Mode, {
  provider = "printone", existingOrder = false, env = process.env, readBlob, fetch: fetchImpl,
}: FulfilmentDeps = {}): TrackedFulfilmentProvider {
  // print.one test mode is always the mock: our account has no print.one test key.
  const printoneKey = mode === "live" ? env.PRINTONE_LIVE_API_KEY?.trim() : undefined;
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
  return createPrintOneProvider({
    apiKey: printoneKey!,
    mode,
    readBlob,
    fetch: fetchImpl,
    campaignIds: printoneCampaignIds(env),
    printFiles: { secret: env.PRINT_FILE_URL_SECRET, siteUrl: SITE_URL },
  });
}

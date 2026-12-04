/**
 * Which fulfilment providers are configured, from env only (secrets never live in code).
 *
 * - print.one: `PRINTONE_TEST_API_KEY` / `PRINTONE_LIVE_API_KEY`. Always counts as configured for
 *   routing, because it is the fallback for every country (Task 5 decides mock vs real).
 * - Lob: `LOB_TEST_API_KEY` (test_…) / `LOB_LIVE_API_KEY` (live_…). Lob test keys never print.
 * - Stannp: one `STANNP_API_KEY` for both modes; test mode sends `test=true` (never dispatched, not charged).
 *   `STANNP_FIRST_CLASS=true` adds the optional FIRST_CLASS postage upgrade.
 */
import type { Mode, ProviderName } from "@/core/constants";

type Env = Record<string, string | undefined>;

function read(env: Env, name: string): string | undefined {
  const v = env[name]?.trim();
  return v ? v : undefined;
}

function lobKeyName(mode: Mode): string {
  return mode === "live" ? "LOB_LIVE_API_KEY" : "LOB_TEST_API_KEY";
}

export function providerConfigured(provider: ProviderName, mode: Mode, env: Env = process.env): boolean {
  switch (provider) {
    case "printone":
      return true;
    case "lob":
      return read(env, lobKeyName(mode))?.startsWith(`${mode}_`) ?? false;
    case "stannp":
      return read(env, "STANNP_API_KEY") !== undefined;
  }
}

export function lobApiKey(mode: Mode, env: Env = process.env): string {
  const key = read(env, lobKeyName(mode));
  if (!key) throw new Error(`${lobKeyName(mode)} is not set`);
  return key;
}

export function stannpSettings(mode: Mode, env: Env = process.env): { apiKey: string; test: boolean; firstClass: boolean } {
  const apiKey = read(env, "STANNP_API_KEY");
  if (!apiKey) throw new Error("STANNP_API_KEY is not set");
  return { apiKey, test: mode !== "live", firstClass: read(env, "STANNP_FIRST_CLASS") === "true" };
}

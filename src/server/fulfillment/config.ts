/**
 * Which fulfilment providers are configured, from env only (secrets never live in code).
 *
 * - print.one: `PRINTONE_LIVE_API_KEY` for live printing, plus one portal campaign per card format
 *   (`PRINTONE_CAMPAIGN_A6`, `PRINTONE_CAMPAIGN_SQUARE`). It is the fallback route for every country
 *   and always uses the mock for test submissions.
 * - Lob: `LOB_TEST_API_KEY` (test_…) / `LOB_LIVE_API_KEY` (live_…). Lob test keys never print.
 * - Stannp: one `STANNP_API_KEY` for both modes; test mode sends `test=true` (never dispatched, not charged).
 *   `STANNP_FIRST_CLASS=true` adds the optional FIRST_CLASS postage upgrade.
 */
import type { Format, Mode, ProviderName } from "@/core/constants";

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

/** print.one v3 campaign id per card format. A missing one fails that format's submissions with a hint. */
export function printoneCampaignIds(env: Env = process.env): Partial<Record<Format, string>> {
  const ids: Partial<Record<Format, string>> = {};
  const a6 = read(env, "PRINTONE_CAMPAIGN_A6");
  const square = read(env, "PRINTONE_CAMPAIGN_SQUARE");
  if (a6) ids.a6 = a6;
  if (square) ids.square = square;
  return ids;
}

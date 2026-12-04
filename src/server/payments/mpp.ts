/** Machine Payments Protocol (MPP) settings. Dependency-free, so discovery surfaces can read the flag cheaply. */
import type { Mode } from "@/core/constants";

/** Machine Payments Protocol is off unless MPP_ENABLED is exactly "true"; discovery surfaces hide pay_with_mpp while off. */
export function mppEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.MPP_ENABLED === "true";
}

/** The Stripe Profile (network id) that receives machine payments in a mode: `profile_…` live, `profile_test_…` test. */
export function mppProfileId(mode: Mode, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const id = env[mode === "live" ? "STRIPE_PROFILE_ID" : "STRIPE_TEST_PROFILE_ID"]?.trim();
  if (!id?.startsWith("profile_")) return undefined;
  return id.startsWith("profile_test_") === (mode === "test") ? id : undefined;
}

/** MCP `_meta` keys of the MPP transport (paymentauth.org). */
export const MPP_CREDENTIAL_META_KEY = "org.paymentauth/credential";
export const MPP_RECEIPT_META_KEY = "org.paymentauth/receipt";
export const MPP_PAYMENT_REQUIRED_META_KEY = "org.paymentauth/payment-required";

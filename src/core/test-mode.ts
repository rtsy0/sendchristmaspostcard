/**
 * Test mode (Stripe sandbox, nothing printed) exists only outside production:
 * local development and Vercel previews. Every surface uses this one rule.
 */
export function testModeAllowed(vercelEnv: string | undefined): boolean {
  return vercelEnv !== "production";
}

export const TEST_MODE_UNAVAILABLE = "Test mode is not available on sendchristmaspostcard.com.";
export const TEST_MODE_HINT = 'Use mode "live". Nothing is charged until the person pays on the checkout page, and orders can be cancelled before printing.';

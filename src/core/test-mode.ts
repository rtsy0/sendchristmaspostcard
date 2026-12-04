/**
 * Test mode (Stripe sandbox, nothing printed) exists only outside production:
 * local development and Vercel previews. Every surface uses this one rule.
 */
export function testModeAllowed(vercelEnv: string | undefined): boolean {
  return vercelEnv !== "production";
}

/** Machine Payments Protocol is off unless MPP_ENABLED is exactly "true"; discovery surfaces hide pay_with_mpp while off. */
export function mppEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.MPP_ENABLED === "true";
}

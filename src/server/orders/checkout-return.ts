import { createHash } from "node:crypto";

export const CHECKOUT_RETURN_PATH = "/checkout/return";

// Each draft gets its own cookie so that preparing a second order preserves the first return link.
export function checkoutReturnCookie(ref: string) {
  return `scp_return_${createHash("sha256").update(ref).digest("hex")}`;
}

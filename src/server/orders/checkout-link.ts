import { SITE_URL } from "@/lib/site";

export const CHECKOUT_SESSION_ID = /^cs_(test|live)_[A-Za-z0-9_-]{1,250}$/;

export function checkoutLink(sessionId: string): string {
  return `${SITE_URL}/checkout/${sessionId}`;
}

export function stripeCheckoutTarget(value: string) {
  const url = URL.parse(value);
  return url?.origin === "https://checkout.stripe.com" && !url.username && !url.password ? url : null;
}

export function upgradeCheckoutLink(value: string): string {
  // An idempotent retry may replay a response recorded before the first-party link was introduced.
  const sessionId = stripeCheckoutTarget(value)?.pathname.match(/^\/c\/pay\/([^/]+)$/)?.[1];
  return sessionId && CHECKOUT_SESSION_ID.test(sessionId) ? checkoutLink(sessionId) : value;
}

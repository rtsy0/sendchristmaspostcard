/**
 * Machine Payments Protocol (MPP) handshake over HTTP 402 and MCP, paid with Stripe Shared Payment Tokens (SPTs).
 * mppx issues and verifies the HMAC-bound challenges; the order service owns guards, the order lease and recording.
 */
import { createHmac } from "node:crypto";
import { Mcp, Receipt } from "mppx";
import { Mppx, Transport } from "mppx/server/core";
import { charge } from "mppx/stripe/server/spt";
import type { Mode } from "@/core/constants";
import { SITE_URL } from "@/lib/site";
import { mppEnabled, mppProfileId } from "./mpp";
import { stripeKey } from "./stripe";

/** MPP is offered for a mode when the flag is on and the mode has both a Stripe key and a Stripe Profile. */
export function mppAvailable(mode: Mode): boolean {
  return mppEnabled() && Boolean(stripeKey(mode) && mppProfileId(mode));
}

/** Payment methods a token may carry: cards, also when they come from a Link wallet. */
export const MPP_PAYMENT_METHOD_TYPES = ["card", "link"];

/** Challenge signing secret derived from the mode's Stripe key, as Stripe's MPP guide does, so no extra secret is needed. */
function signingSecret(key: string) {
  return createHmac("sha256", key).update("mpp-challenge-signing").digest("base64");
}

/** The subset of the Stripe client mppx calls. The order service passes one that charges through OrderPayments. */
export type MppStripeClient = {
  paymentIntents: { create(params: Record<string, unknown>, options?: Record<string, unknown>): Promise<{ id: string; status: string }> };
};

export type MppRoute = {
  amount: string;
  currency: string;
  decimals: number;
  description: string;
  scope: string;
  paymentIntentOptions: (context: { credential: { payload: unknown } }) => Promise<Record<string, unknown>>;
};

/** MPP payment-required data, sent in a tool result's `_meta["org.paymentauth/payment-required"]`. */
export type McpPaymentRequired = { httpStatus: number; challenges: unknown[]; problem?: { type: string; title: string; detail: string; status: number } };
export type McpInput = { _meta?: Record<string, unknown> };

/**
 * MPP over MCP as a tool result rather than a JSON-RPC error: our tool handlers already return structured error
 * results, and MPP clients (mppx's McpClient) read the challenge from either. Credentials arrive in the request
 * `_meta["org.paymentauth/credential"]`; receipts leave in the result `_meta["org.paymentauth/receipt"]`.
 */
const mcpSdk = Transport.mcpSdk();
const mcpToolResult = Transport.from<McpInput, McpPaymentRequired, Record<string, unknown>, Record<string, unknown>>({
  name: "mcp-tool-result",
  captureRequest: () => ({ hasBody: true, headers: new Headers(), method: "POST", url: new URL("mcp://request/sdk") }),
  getCredential: (input) => mcpSdk.getCredential(input),
  respondChallenge: ({ challenge, error }) => ({
    httpStatus: error?.status ?? 402,
    challenges: [challenge],
    ...(error && { problem: error.toProblemDetails(challenge.id) }),
  }),
  respondReceipt: ({ receipt, response, challengeId }) => ({
    ...response,
    _meta: { ...(response._meta as object | undefined), [Mcp.receiptMetaKey]: { ...receipt, challengeId } },
  }),
});

export type MppHttpResult = { status: 402; challenge: Response } | { status: 200; withReceipt(response: Response): Response };
export type MppMcpResult =
  | { status: 402; challenge: McpPaymentRequired }
  | { status: 200; withReceipt(result: Record<string, unknown>): Record<string, unknown> };

function mppxFor(mode: Mode, client: MppStripeClient, transport: "http" | "mcp") {
  const key = stripeKey(mode);
  const networkId = mppProfileId(mode);
  if (!key || !networkId) throw new Error("Machine payments are not configured for this mode.");
  return Mppx.create({
    methods: [charge({ client, networkId, paymentMethodTypes: MPP_PAYMENT_METHOD_TYPES })],
    secretKey: signingSecret(key),
    realm: new URL(SITE_URL).host,
    ...(transport === "mcp" ? { transport: mcpToolResult } : {}),
  });
}

/** Runs the MPP handshake for one order over HTTP: a 402 challenge, or a verified charge ready for its receipt. */
export function chargeOverHttp(mode: Mode, client: MppStripeClient, route: MppRoute, request: Request): Promise<MppHttpResult> {
  const mppx = mppxFor(mode, client, "http") as unknown as { charge(route: MppRoute): (input: Request) => Promise<MppHttpResult> };
  return mppx.charge(route)(request);
}

/** Runs the MPP handshake for one order over MCP tool calls. */
export function chargeOverMcp(mode: Mode, client: MppStripeClient, route: MppRoute, input: McpInput): Promise<MppMcpResult> {
  const mppx = mppxFor(mode, client, "mcp") as unknown as { charge(route: MppRoute): (input: McpInput) => Promise<MppMcpResult> };
  return mppx.charge(route)(input);
}

/** Whether a request carries an MPP credential (it may still be malformed; mppx decides). */
export function hasMppCredential(input: { transport: "http"; request: Request } | { transport: "mcp"; meta?: Record<string, unknown> }) {
  if (input.transport === "mcp") return input.meta?.[Mcp.credentialMetaKey] != null;
  return /^\s*payment\s/i.test(input.request.headers.get("authorization") ?? "");
}

/** The receipt as the `Payment-Receipt` header carries it, for JSON bodies and MCP structured content. */
export function serializeReceipt(receipt: Record<string, unknown>) {
  const { challengeId: _challengeId, ...rest } = receipt;
  void _challengeId;
  return Receipt.serialize(rest as Receipt.Receipt);
}

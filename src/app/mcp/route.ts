import type { Implementation } from "@modelcontextprotocol/sdk/types.js";
import { createMcpHandler } from "mcp-handler";
import { registerPostcardTools } from "@/agent/tools";
import { LIMITS } from "@/core/constants";
import { CURRENCY_RULE } from "@/core/currency";
import { formatMoney } from "@/core/money";
import { CUSTOM_ART_GUIDANCE, FRONT_CHOICE } from "@/lib/front-guidance";
import { SITE_URL } from "@/lib/site";
import { AppError, type RequestContext } from "@/server/contracts";
import { boundedBody } from "@/server/http/route";
import { mppEnabled } from "@/server/payments/mpp";
import { clientIp } from "@/server/security/ip";
import { mcpServerInfo } from "@/server/seo/site";

export const maxDuration = 60;

/** Server instructions. Machine payments (pay_with_mpp) are explained only while MPP_ENABLED is on, like the tool itself. */
function mcpInstructions(mpp: boolean) {
  return [
    "Send Christmas Postcard prints a real postcard and mails it to any address worldwide. Prices include postage and VAT: from EUR 3.25 per card.",
    `${CURRENCY_RULE} Never ask the user to choose a currency. The Stripe checkout page asks the payer for an email for the receipt and can show the total in their own currency.`,
    "Use it when a user wants a physical Christmas card in someone's letterbox, not an e-card.",
    `${FRONT_CHOICE} Ready-made designs come from list_designs; a custom front goes through upload_photo.`,
    CUSTOM_ART_GUIDANCE,
    "Flow: choose the front, then quote_postcard (price + order-by date per country), then prepare_postcard with an explicit mode.",
    "prepare_postcard returns front and back previews: show both to the user. It also returns a checkoutUrl for the user to pay.",
    mpp && `If you hold a Machine Payments Protocol credential and the user approves the exact total, you can pay with pay_with_mpp instead: card only, orders up to ${formatMoney(LIMITS.mppMaxOrderMinor, "EUR")} or the equivalent.`,
    "Poll get_order_status with the private ref afterwards. Always send mode 'live'; test mode is not available on sendchristmaspostcard.com.",
    mpp ? "Nothing is charged until the person pays on the Stripe page or you pay with pay_with_mpp." : "Nothing is charged until the person pays on the Stripe page.",
    "Never guess address fields; ask the user. Nothing prints until the order is paid. Unpaid orders can be cancelled with cancel_order.",
  ].filter(Boolean).join(" ");
}
const maxBytes = Math.ceil(LIMITS.maxUploadBytes / 3) * 4 + 128 * 1024;

async function handler(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(SITE_URL).origin && origin !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const context: RequestContext = { ip: clientIp(request), surface: "mcp", idempotencyKey: request.headers.get("idempotency-key") ?? undefined };
  const mpp = mppEnabled();
  const serverInfo: Implementation = mcpServerInfo(mpp);
  const handle = createMcpHandler((server) => registerPostcardTools(server, context), {
    serverInfo,
    instructions: mcpInstructions(mpp),
  });
  if (request.method !== "POST") return handle(request);
  try {
    const body = await boundedBody(request, maxBytes, new AppError("validation_failed", "Tool request is too large.", { status: 413 }));
    return handle(new Request(request.url, { method: "POST", headers: request.headers, body: new Uint8Array(body), signal: request.signal }));
  } catch (error) {
    return new Response(null, { status: error instanceof AppError ? error.opts.status ?? 400 : 400 });
  }
}

export { handler as GET, handler as POST, handler as DELETE };

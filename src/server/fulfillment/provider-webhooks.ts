import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Mode, ProviderName, RecipientStatus } from "@/core/constants";
import { AppError } from "@/server/contracts";
import { printoneWebhookHandler } from "./printone";
import { stannpStatus } from "./stannp";

export type ProviderUpdate = { providerOrderId: string; status: RecipientStatus; mode?: Mode };

function unauthorized() {
  return new AppError("validation_failed", "Invalid fulfilment webhook signature.", { status: 401 });
}

function matches(secret: string | undefined, signature: string | null, message: string) {
  if (!secret || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(message).digest(), Buffer.from(signature, "hex"));
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("validation_failed", "Invalid fulfilment webhook payload.", { status: 400 });
  }
}

const LobEvent = z.object({ reference_id: z.string().regex(/^psc_[a-z0-9]+$/i), event_type: z.object({ id: z.string() }) });
const LOB_STATUSES = new Map<string, RecipientStatus>([
  ["postcard.created", "submitted"], ["postcard.rendered_pdf", "submitted"], ["postcard.mailed", "mailed"],
  ["postcard.in_transit", "mailed"], ["postcard.in_local_area", "mailed"], ["postcard.processed_for_delivery", "mailed"],
  ["postcard.delivered", "mailed"], ["postcard.re-routed", "mailed"], ["postcard.returned_to_sender", "failed"],
  ["postcard.failed", "failed"], ["postcard.deleted", "cancelled"],
]);

const StannpEvent = z.object({
  event: z.literal("mailpiece_status"),
  mailpieces: z.array(z.object({
    id: z.union([z.number().int().positive(), z.string().regex(/^[1-9]\d*$/)]),
    status: z.string(), dispatched: z.string().nullable().optional(),
  })).max(250),
});

export async function parseProviderWebhook(provider: ProviderName, raw: string, headers: Headers, now = new Date()): Promise<ProviderUpdate[]> {
  if (provider === "printone") {
    const updates = await printoneWebhookHandler(raw, headers);
    if (!updates.length) return [];
    const parsed = z.object({ data: z.object({ isBillable: z.boolean().optional() }) }).safeParse(parseJson(raw));
    const billable = parsed.success ? parsed.data.data.isBillable : undefined;
    const mode = billable === undefined ? undefined : billable ? "live" : "test";
    return updates.map((update) => ({ ...update, mode }));
  }
  if (provider === "lob") {
    const timestamp = headers.get("lob-signature-timestamp");
    if (!timestamp || !/^\d{10}$/.test(timestamp) || Math.abs(now.getTime() / 1000 - Number(timestamp)) > 300) throw unauthorized();
    const signature = headers.get("lob-signature");
    const isTest = matches(process.env.LOB_TEST_WEBHOOK_SECRET, signature, `${timestamp}.${raw}`);
    const isLive = matches(process.env.LOB_LIVE_WEBHOOK_SECRET, signature, `${timestamp}.${raw}`);
    if (isTest === isLive) throw unauthorized();
    const body = LobEvent.safeParse(parseJson(raw));
    if (!body.success) return [];
    const status = LOB_STATUSES.get(body.data.event_type.id);
    return status ? [{ providerOrderId: body.data.reference_id, mode: isTest ? "test" : "live", status }] : [];
  }
  if (!matches(process.env.STANNP_WEBHOOK_SECRET, headers.get("x-stannp-signature"), raw)) throw unauthorized();
  const body = StannpEvent.safeParse(parseJson(raw));
  if (!body.success) return [];
  // Stannp sandbox previews are unmailed and use local synthetic IDs, not account mailpiece IDs.
  return body.data.mailpieces.map((mailpiece) => ({
    providerOrderId: String(mailpiece.id), mode: "live", status: stannpStatus(mailpiece).status,
  }));
}

import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { parseProviderWebhook } from "./provider-webhooks";

const now = new Date("2026-12-04T00:00:00Z");
const secret = "provider-webhook-fixture";
const hmac = (body: string) => createHmac("sha256", secret).update(body).digest("hex");

afterEach(() => vi.unstubAllEnvs());

it("binds a recent Lob notification to the environment selected by its signing key", async () => {
  vi.stubEnv("LOB_TEST_WEBHOOK_SECRET", secret);
  const body = JSON.stringify({ event_type: { id: "postcard.mailed" }, reference_id: "psc_fixture" });
  const timestamp = String(now.getTime() / 1000);
  const headers = new Headers({ "Lob-Signature-Timestamp": timestamp, "Lob-Signature": hmac(`${timestamp}.${body}`) });
  await expect(parseProviderWebhook("lob", body, headers, now)).resolves.toEqual([
    { providerOrderId: "psc_fixture", status: "mailed", mode: "test" },
  ]);
  await expect(parseProviderWebhook("lob", body, headers, new Date(now.getTime() + 301000))).rejects.toMatchObject({ opts: { status: 401 } });
});

it("verifies a signed Stannp mailpiece payload without exposing personal fields", async () => {
  vi.stubEnv("STANNP_WEBHOOK_SECRET", secret);
  const body = JSON.stringify({ event: "mailpiece_status", mailpieces: [{ id: 123, status: "dispatched", name: "Private" }] });
  const headers = new Headers({ "X-Stannp-Signature": hmac(body) });
  await expect(parseProviderWebhook("stannp", body, headers, now)).resolves.toEqual([
    { providerOrderId: "123", status: "mailed", mode: "live" },
  ]);
  headers.set("X-Stannp-Signature", hmac(`${body} `));
  await expect(parseProviderWebhook("stannp", body, headers, now)).rejects.toMatchObject({ opts: { status: 401 } });
});

it("passes print.one item updates through with composite ids and live mode", async () => {
  vi.stubEnv("PRINTONE_WEBHOOK_SECRET", secret);
  const body = JSON.stringify({
    event: "order_status_update",
    data: { id: "ord_1", campaignId: "cmp_1", status: "order_cancelled", friendlyStatus: "Cancelled", draft: false, recipient: { name: "Private" } },
  });
  const headers = new Headers({ "x-webhook-hmac-sha256": createHmac("sha256", secret).update(body).digest("base64") });
  await expect(parseProviderWebhook("printone", body, headers, now)).resolves.toEqual([
    { providerOrderId: "cmp_1:ord_1", status: "cancelled", mode: "live" },
  ]);
});

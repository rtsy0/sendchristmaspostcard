/**
 * print.one v3 proof: one DRAFT item through the exact request path the live adapter uses. It never sends a card.
 *
 *   PRINTONE_PROOF_CAMPAIGN=cmp_… PRINTONE_API_KEY=… npx tsx scripts/printone-v3-proof.ts
 *
 * Optional env:
 *   PRINTONE_PROOF_FRONT_URL=https://…     public image URL for the `front` merge variable
 *   PRINTONE_PROOF_BACK_URL=https://…      public image URL for the `back` merge variable
 *       default: the sample print files on the live site,
 *       https://sendchristmaspostcard.com/print-examples/a6-{front|back}.png
 *       (print.one fetches the URLs itself, so localhost does not work)
 *   PRINTONE_PROOF_OUT=<dir>               default: a new folder under the OS temp dir
 *
 * What it does:
 *   1. GET the campaign and print its products, finishes, designs and status.
 *   2. Check that both image URLs answer 200 with an image, and save a copy of each.
 *   3. POST one item with `draft: true`, a sample Dutch recipient and mergeVariables { front, back } = the
 *      two URLs, built with the production buildItemRequest. The request is refused locally unless it is a
 *      draft without a send date. A draft is never delivered unless someone calls …/items/{id}/send, which
 *      this script never does.
 *   4. Find the draft in the campaign item listing (`filter.draft`), report its status, and check that
 *      `mergeVariables.back` comes back unchanged (the adapter's duplicate check reads our token from it).
 *   5. Print how to remove the draft. print.one v3 does not address API drafts by id: GET /items/{id},
 *      …/preview and …/cancel all answer 404. So the script cannot fetch a PDF preview or cancel the
 *      draft; it has to be deleted in the print.one portal.
 * The API key is never printed or written to disk.
 */
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { Format } from "@/core/constants";
import { PRINTONE_CANVAS, buildItemRequest, createPrintOneClient } from "@/server/fulfillment/printone";
import type { PrintOneCampaign, PrintOneItem, PrintOnePage } from "@/server/fulfillment/printone-types";
import { assertDraftRequest, draftCleanupGuidance, draftListQueries, summarizeListedDraft } from "./printone-proof-helpers";

const SAMPLE_BASE = "https://sendchristmaspostcard.com/print-examples";

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

function data<T>(body: unknown): T | undefined {
  return body && typeof body === "object" && "data" in body ? (body as { data: T }).data : (body as T | undefined);
}

/** Fetch a proof image the way print.one will: it must be public, 200 and an image. */
async function checkImage(url: string, side: string, out: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`${side} URL answered HTTP ${res.status} (${type || "no content type"}): ${url}`);
  const data = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(data).metadata();
  await writeFile(path.join(out, `${side}.${meta.format === "jpeg" ? "jpg" : meta.format ?? "img"}`), data);
  return { url, contentType: type, bytes: data.length, width: meta.width, height: meta.height };
}

async function main() {
  const apiKey = env("PRINTONE_API_KEY");
  const campaignId = env("PRINTONE_PROOF_CAMPAIGN");
  const format: Format = "a6";
  if (!apiKey || !campaignId) throw new Error("Set PRINTONE_API_KEY and PRINTONE_PROOF_CAMPAIGN.");
  const frontUrl = env("PRINTONE_PROOF_FRONT_URL") ?? `${SAMPLE_BASE}/${format}-front.png`;
  const backUrl = env("PRINTONE_PROOF_BACK_URL") ?? `${SAMPLE_BASE}/${format}-back.png`;
  const out = env("PRINTONE_PROOF_OUT") ?? await mkdtemp(path.join(tmpdir(), "printone-proof-"));
  await mkdir(out, { recursive: true });
  const client = createPrintOneClient({ apiKey });
  const report: Record<string, unknown> = { campaignId, format, startedAt: new Date().toISOString() };

  // 1. Campaign
  const campaignRes = await client.getCampaign(campaignId);
  if (!campaignRes.ok) throw new Error(`GET campaign failed: HTTP ${campaignRes.status} ${JSON.stringify(campaignRes.body)}`);
  const campaign = data<PrintOneCampaign>(campaignRes.body)!;
  report.campaign = {
    name: campaign.name, status: campaign.status, scheduleType: campaign.scheduleType, mergeVariables: campaign.mergeVariables,
    destinations: campaign.destinations.map((d) => ({ destination: d.destination, product: d.product, finish: d.finish, threshold: d.threshold, designId: d.designId, enabled: d.enabled })),
  };
  console.log("Campaign:", JSON.stringify(report.campaign, null, 2));
  if (campaign.destinations.some((d) => d.product !== PRINTONE_CANVAS[format].format)) {
    console.warn(`Warning: not every destination uses ${PRINTONE_CANVAS[format].format}.`);
  }

  // 2. Image URLs (print.one fetches these itself when it renders the preview and the mailing)
  report.images = { front: await checkImage(frontUrl, "front", out), back: await checkImage(backUrl, "back", out) };
  console.log("Images:", JSON.stringify(report.images));

  let item: PrintOneItem | undefined;
  try {
    // 3. Draft item
    const createdAt = new Date();
    const request = buildItemRequest({
      address: { name: "Proef Ontvanger", line1: "Damrak 1", postalCode: "1012 LG", city: "Amsterdam", country: "NL" },
      frontUrl, backUrl, draft: true,
    });
    assertDraftRequest(request);
    const created = await client.addItem(campaignId, request);
    if (!created.ok) throw new Error(`POST item failed: HTTP ${created.status} ${JSON.stringify(created.body)}`);
    item = data<PrintOneItem>(created.body)!;
    report.item = {
      id: item.id, draft: item.draft, status: item.status, friendlyStatus: item.friendlyStatus, destination: item.destination,
      format: item.format, finish: item.finish, sendDate: item.sendDate, warnings: item.warnings, errors: item.errors,
      mergeVariables: item.mergeVariables,
    };
    console.log("Draft item:", JSON.stringify(report.item, null, 2));
    if (item.draft !== true) console.warn("WARNING: print.one did not mark the item as a draft. Cancel it in the portal now.");

    // 4. Drafts are only visible in the campaign listing with a draft filter (GET /items/{id} answers 404).
    const since = new Date(createdAt.getTime() - 10 * 60_000);
    const attempts: { query: string; httpStatus: number }[] = [];
    for (const query of draftListQueries(since)) {
      const listed = await client.listItems(campaignId, query);
      attempts.push({ query: `filter.draft=${query["filter.draft"]}`, httpStatus: listed.status });
      if (!listed.ok) continue;
      report.listCheck = { attempts, ...summarizeListedDraft(listed.body as PrintOnePage<PrintOneItem> | null, { itemId: item.id, frontUrl, backUrl }) };
      break;
    }
    report.listCheck ??= { attempts, found: false };
    console.log("List check:", JSON.stringify(report.listCheck));
  } finally {
    // 5. Cleanup has to happen by hand: the API cannot preview, cancel or delete an API draft.
    if (item) {
      report.cleanup = { manual: true, itemId: item.id, guidance: draftCleanupGuidance(campaignId, item.id) };
      console.warn(draftCleanupGuidance(campaignId, item.id).join("\n"));
    }
    report.finishedAt = new Date().toISOString();
    await writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2));
    console.log(`Saved artwork and report.json in ${out}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

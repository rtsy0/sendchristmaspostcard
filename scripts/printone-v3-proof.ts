/**
 * print.one v3 proof: one DRAFT item through the exact request path the live adapter uses, then cleanup.
 *
 *   PRINTONE_PROOF_CAMPAIGN=cmp_… PRINTONE_API_KEY=… npx tsx scripts/printone-v3-proof.ts
 *
 * Optional env:
 *   PRINTONE_PROOF_FORMAT=a6|square        default a6
 *   PRINTONE_PROOF_FRONT_URL=https://…     public image URL for the `front` merge variable
 *   PRINTONE_PROOF_BACK_URL=https://…      public image URL for the `back` merge variable
 *       default: the sample print files on the live site,
 *       https://sendchristmaspostcard.com/print-examples/{a6|square}-{front|back}.png
 *       (print.one fetches the URLs itself, so localhost does not work)
 *   PRINTONE_PROOF_OUT=<dir>               default: a new folder under the OS temp dir
 *   PRINTONE_PROOF_KEEP=1                  leave the draft in place
 *
 * What it does:
 *   1. GET the campaign and print its products, finishes, designs and status.
 *   2. Check that both image URLs answer 200 with an image, and save a copy of each.
 *   3. POST one item with `draft: true`, a sample Dutch recipient and mergeVariables { front, back } = the
 *      two URLs, built with the production buildItemRequest. A draft is never delivered unless someone
 *      calls …/items/{id}/send, which this script never does.
 *   4. List the campaign's draft items to check that `mergeVariables.back` comes back unchanged (the
 *      adapter's duplicate check reads our token from it), then poll the item's PDF preview and save it.
 *   5. Cancel the draft (unless PRINTONE_PROOF_KEEP=1).
 * The API key is never printed or written to disk.
 */
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { Format } from "@/core/constants";
import { PRINTONE_CANVAS, buildItemRequest, createPrintOneClient } from "@/server/fulfillment/printone";
import type { PrintOneCampaign, PrintOneItem, PrintOnePage } from "@/server/fulfillment/printone-types";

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
  const format = (env("PRINTONE_PROOF_FORMAT") ?? "a6") as Format;
  if (!apiKey || !campaignId) throw new Error("Set PRINTONE_API_KEY and PRINTONE_PROOF_CAMPAIGN.");
  if (!(format in PRINTONE_CANVAS)) throw new Error("PRINTONE_PROOF_FORMAT must be a6 or square.");
  const keep = env("PRINTONE_PROOF_KEEP") === "1";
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

    // 4a. Does the list view carry the back URL unchanged? (duplicate check depends on it)
    const listed = await client.listItems(campaignId, {
      "filter.draft": "$eq:true", "filter.createdAt": `$gte:${new Date(createdAt.getTime() - 10 * 60_000).toISOString()}`, limit: "200",
    });
    const mine = (listed.body as PrintOnePage<PrintOneItem> | null)?.data?.find((i) => i.id === item!.id);
    report.listCheck = { httpStatus: listed.status, found: Boolean(mine), backUnchanged: mine?.mergeVariables?.back === backUrl, frontUnchanged: mine?.mergeVariables?.front === frontUrl };
    console.log("List check:", JSON.stringify(report.listCheck));

    // 4b. Preview PDF (print.one renders asynchronously; 404 until ready)
    for (let attempt = 1; attempt <= 24; attempt++) {
      const preview = await client.previewItem(campaignId, item.id);
      if (preview.pdf) {
        const file = path.join(out, "item-preview.pdf");
        await writeFile(file, preview.pdf);
        report.preview = { file, bytes: preview.pdf.length, attempts: attempt };
        break;
      }
      report.preview = { httpStatus: preview.status, attempts: attempt };
      if (preview.status !== 404 && preview.status !== 0) break;
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
    console.log("Preview:", JSON.stringify(report.preview));
    const after = await client.getItem(campaignId, item.id);
    const latest = data<PrintOneItem>(after.body);
    report.itemAfterPreview = { httpStatus: after.status, status: latest?.status, friendlyStatus: latest?.friendlyStatus, errors: latest?.errors, warnings: latest?.warnings };
  } finally {
    // 5. Cleanup
    if (!keep && item) {
      const res = await client.cancelItem(campaignId, item.id);
      report.cleanup = { cancelItem: res.status };
      console.log("Cleanup:", JSON.stringify(report.cleanup));
      if (!res.ok) console.warn("Draft was not cancelled. Cancel it in the portal.");
    }
    report.finishedAt = new Date().toISOString();
    await writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2));
    console.log(`Saved artwork, preview and report.json in ${out}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

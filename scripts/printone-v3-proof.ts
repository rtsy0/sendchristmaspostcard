/**
 * print.one v3 proof: one DRAFT item through the exact request path the live adapter uses, then cleanup.
 *
 *   PRINTONE_PROOF_CAMPAIGN=cmp_… PRINTONE_API_KEY=… npx tsx scripts/printone-v3-proof.ts
 *
 * Optional env: PRINTONE_PROOF_FORMAT=a6|square (default a6), PRINTONE_PROOF_OUT=<dir> (default a new
 * folder under the OS temp dir), PRINTONE_PROOF_KEEP=1 (leave the draft and its files in place).
 *
 * What it does:
 *   1. GET the campaign and print its products, finishes, designs and status.
 *   2. Render a sample front and back (back with the reserved address zone outlined), normalise them
 *      like production (prepareArtwork) and upload both as custom files.
 *   3. POST one item with `draft: true` and a sample Dutch recipient. A draft is never delivered
 *      unless someone calls …/items/{id}/send, which this script never does.
 *   4. List the campaign's draft items to check that our back file name comes back in mergeVariables
 *      (the adapter's duplicate check depends on it), then poll the item's PDF preview and save it.
 *   5. Cancel the draft and delete the two files (unless PRINTONE_PROOF_KEEP=1).
 * The API key is never printed or written to disk.
 */
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import type { Format } from "@/core/constants";
import {
  PRINTONE_CANVAS,
  buildItemRequest,
  createPrintOneClient,
  itemIdentity,
  prepareArtwork,
  printFileName,
  refHashFor,
  uploadPrintFile,
} from "@/server/fulfillment/printone";
import type { PrintOneCampaign, PrintOneItem, PrintOnePage } from "@/server/fulfillment/printone-types";

/** Reserved zone on the back (bleed-canvas pixels), from docs/printone.md. */
const ZONES: Record<Format, { x: number; stripY: number; stripX: number }> = {
  a6: { x: 1053, stripY: 1041, stripX: 131 },
  square: { x: 1051, stripY: 1556, stripX: 95 },
};

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

function data<T>(body: unknown): T | undefined {
  return body && typeof body === "object" && "data" in body ? (body as { data: T }).data : (body as T | undefined);
}

function sampleArt(format: Format, side: "front" | "back"): Promise<Buffer> {
  const { width, height } = PRINTONE_CANVAS[format];
  const zone = ZONES[format];
  const svg = side === "front"
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b3d2e"/><stop offset="1" stop-color="#a4161a"/></linearGradient></defs>
        <rect width="100%" height="100%" fill="url(#g)"/>
        <rect x="35" y="35" width="${width - 70}" height="${height - 70}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="20 12"/>
        <text x="50%" y="46%" font-family="sans-serif" font-size="120" fill="#fff" text-anchor="middle">FRONT PROOF</text>
        <text x="50%" y="58%" font-family="sans-serif" font-size="48" fill="#fff" text-anchor="middle">Draft only, not for mailing. Dashed line = trim.</text>
      </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
        <rect width="100%" height="100%" fill="#fff"/>
        <rect x="35" y="35" width="${width - 70}" height="${height - 70}" fill="none" stroke="#888" stroke-width="3" stroke-dasharray="20 12"/>
        <path d="M${zone.x} 0 V${height} M${zone.stripX} ${zone.stripY} H${zone.x}" stroke="#e00" stroke-width="3" fill="none"/>
        <text x="120" y="260" font-family="sans-serif" font-size="72" fill="#222">BACK PROOF</text>
        <text x="120" y="360" font-family="sans-serif" font-size="40" fill="#444">Message area. The red lines mark the reserved</text>
        <text x="120" y="420" font-family="sans-serif" font-size="40" fill="#444">zone print.one covers with address and postage.</text>
      </svg>`;
  return sharp(Buffer.from(svg)).flatten({ background: "#ffffff" }).png().toBuffer();
}

async function main() {
  const apiKey = env("PRINTONE_API_KEY");
  const campaignId = env("PRINTONE_PROOF_CAMPAIGN");
  const format = (env("PRINTONE_PROOF_FORMAT") ?? "a6") as Format;
  if (!apiKey || !campaignId) throw new Error("Set PRINTONE_API_KEY and PRINTONE_PROOF_CAMPAIGN.");
  if (!(format in PRINTONE_CANVAS)) throw new Error("PRINTONE_PROOF_FORMAT must be a6 or square.");
  const keep = env("PRINTONE_PROOF_KEEP") === "1";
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

  // 2. Files (same normalisation and naming as production, under a throwaway proof ref)
  const refHash = refHashFor(`scp_proof_${randomBytes(12).toString("hex")}`);
  const frontArt = await prepareArtwork(await sampleArt(format, "front"), format, "front");
  const backArt = await prepareArtwork(await sampleArt(format, "back"), format, "back");
  await writeFile(path.join(out, `front.${frontArt.ext}`), frontArt.data);
  await writeFile(path.join(out, `back.${backArt.ext}`), backArt.data);
  const front = await uploadPrintFile(client, printFileName(refHash, 0, "front", frontArt.data, frontArt.ext), frontArt);
  const back = await uploadPrintFile(client, printFileName(refHash, 0, "back", backArt.data, backArt.ext), backArt);
  report.files = { front, back };
  console.log("Uploaded:", JSON.stringify(report.files));

  let item: PrintOneItem | undefined;
  try {
    // 3. Draft item
    const createdAt = new Date();
    const request = buildItemRequest({
      address: { name: "Proef Ontvanger", line1: "Damrak 1", postalCode: "1012 LG", city: "Amsterdam", country: "NL" },
      front, back, draft: true,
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

    // 4a. Does the list view carry our back file name? (duplicate check depends on it)
    const listed = await client.listItems(campaignId, {
      "filter.draft": "$eq:true", "filter.createdAt": `$gte:${new Date(createdAt.getTime() - 10 * 60_000).toISOString()}`, limit: "200",
    });
    const mine = (listed.body as PrintOnePage<PrintOneItem> | null)?.data?.find((i) => i.id === item!.id);
    report.listCheck = { httpStatus: listed.status, found: Boolean(mine), identity: mine ? itemIdentity(mine) : null, scpFilesKept: typeof mine?.mergeVariables?.scpFiles === "string" };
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
    if (!keep) {
      const cleanup: Record<string, number> = {};
      let cancelled = !item;
      if (item) {
        const res = await client.cancelItem(campaignId, item.id);
        cleanup.cancelItem = res.status;
        cancelled = res.ok;
      }
      if (cancelled) {
        for (const [side, file] of Object.entries({ front, back })) {
          if (file.id) cleanup[`delete_${side}`] = (await client.deleteFile(file.id)).status;
        }
      } else {
        console.warn("Draft was not cancelled, so its files were kept. Cancel it in the portal.");
      }
      report.cleanup = cleanup;
      console.log("Cleanup:", JSON.stringify(cleanup));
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

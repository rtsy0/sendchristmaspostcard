/**
 * Pure helpers for scripts/printone-v3-proof.ts (tested in tests/scripts/printone-proof.test.ts).
 *
 * print.one v3 facts the proof relies on: an item created through the API with `draft: true` is never delivered
 * unless someone calls …/items/{id}/send. Such a draft is NOT addressable by id: GET /items/{id}, …/preview and
 * …/cancel answer 404. It only shows up in the campaign item listing, and only with a `filter.draft` query.
 */
import type { PrintOneAddItemRequest, PrintOneItem, PrintOnePage } from "@/server/fulfillment/printone-types";

/** Refuses anything but a draft without a send date, so the proof can never mail a real card. */
export function assertDraftRequest(request: PrintOneAddItemRequest): void {
  if (request.draft !== true) throw new Error("Refusing to create a print.one item that is not a draft.");
  if (request.sendDate !== undefined) throw new Error("Refusing to create a draft with a sendDate.");
}

/**
 * Listing queries to try in order. The adapter uses the documented `$eq:` operator (docs/printone.md); the plain
 * `true` form is the fallback when the operator form is rejected.
 */
export function draftListQueries(since: Date): Record<string, string>[] {
  const base = { "filter.createdAt": `$gte:${since.toISOString()}`, limit: "200" };
  return [{ "filter.draft": "$eq:true", ...base }, { "filter.draft": "true", ...base }];
}

export type ListedDraft =
  | { found: false; listed: number }
  | {
    found: true; listed: number; draft: boolean | undefined; status: string; friendlyStatus: string | undefined;
    frontUnchanged: boolean; backUnchanged: boolean; errors: PrintOneItem["errors"]; warnings: string[] | undefined;
  };

/** Locates the proof draft in a campaign item listing and checks the merge variables came back unchanged. */
export function summarizeListedDraft(
  page: Pick<PrintOnePage<Pick<PrintOneItem, "id" | "status"> & Partial<PrintOneItem>>, "data"> | null | undefined,
  { itemId, frontUrl, backUrl }: { itemId: string; frontUrl: string; backUrl: string },
): ListedDraft {
  const items = Array.isArray(page?.data) ? page.data : [];
  const mine = items.find((item) => item.id === itemId);
  if (!mine) return { found: false, listed: items.length };
  return {
    found: true, listed: items.length, draft: mine.draft, status: mine.status, friendlyStatus: mine.friendlyStatus,
    // The adapter's duplicate check reads our token back from mergeVariables.back.
    frontUnchanged: mine.mergeVariables?.front === frontUrl, backUnchanged: mine.mergeVariables?.back === backUrl,
    errors: mine.errors, warnings: mine.warnings,
  };
}

/** What to tell the operator: the API cannot preview or cancel a draft, so it has to be removed by hand. */
export function draftCleanupGuidance(campaignId: string, itemId: string): string[] {
  return [
    `The draft item ${itemId} stays in campaign ${campaignId}.`,
    "print.one v3 does not address API drafts by id (GET, preview and cancel answer 404), so this script cannot remove it.",
    "Delete it in the print.one portal: open the campaign, show draft items, and delete this one.",
    "A draft is never printed or mailed unless someone sends it, so leaving it briefly is safe. Do not send it.",
  ];
}

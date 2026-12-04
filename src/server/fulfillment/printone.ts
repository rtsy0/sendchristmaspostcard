/**
 * print.one fulfilment adapter, API v3 (https://api.print.one/docs/v3/swagger.json).
 * Our account cannot use v2 ("Legacy API access not allowed from this origin").
 *
 * CAMPAIGNS. v3 is campaign based and campaigns can only be made in the portal. A campaign carries
 * one product + finish + design per destination (NETHERLANDS, GERMANY, INTERNATIONAL), so we need one
 * campaign per print.one product: env PRINTONE_CAMPAIGN_A6 (POSTCARD_A6) and PRINTONE_CAMPAIGN_SQUARE
 * (POSTCARD_SQ15). Portrait A6 cards need no campaign of their own: the A6 canvas is landscape and we
 * rotate portrait fronts onto it (the back is always landscape), exactly as before.
 *
 * HOW OUR ARTWORK REACHES THE PRINTER (decision, 2026-12-04; see docs/printone.md)
 * Every card has a unique front and back render. Per card we
 *   1. upload the front and the back PNG/JPEG to the account's custom-file storage (POST /v3/custom-files),
 *      normalised to print.one's exact canvas (A6 1819×1311 px, SQ15 1819×1819 px, sRGB, no alpha, ≤ 10 MB);
 *   2. add one item to the format's campaign (POST /v3/campaigns/{id}/items, draft: false) with the
 *      recipient and mergeVariables { front, back } = the uploaded file names. The campaign design's front
 *      page is `<img src="{{{file front}}}">` and its back page `<img src="{{{file back}}}">`, full bleed.
 * The alternative, an image URL in a merge variable, would need public unauthenticated URLs to our
 * private print files that stay valid until print.one renders the mailing (days later on a continuous
 * campaign); a failed fetch fails the render. Custom files keep the artwork inside print.one.
 * print.one overlays the delivery address, postage and barcodes on the reserved zone of the back
 * (see docs/printone.md for the exact zone), so our back render leaves that zone blank.
 *
 * IDEMPOTENCY. An item has no reference field we can set (billingId is campaign-wide), and items can
 * only be filtered by fields like createdAt. So our reference lives in the back file name, which is
 * also a merge variable the design needs: `scp-{sha256(ref)[0:24]}-{recipientIndex}-back-{hash}.png`
 * (never the raw ref, which is a bearer secret). Before creating, and when recovering a lost response,
 * we list the campaign's items created since the dispatch time and match on that name.
 *
 * providerOrderId = `{campaignId}:{itemId}`, because every item endpoint needs both ids.
 *
 * The blob store is injected (`readBlob`) so this module has no storage dependency.
 */
import { externalTimeout } from "@/server/http/deadline";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import sharp, { type Metadata } from "sharp";
import type { Format, Mode, RecipientStatus } from "@/core/constants";
import type { Address } from "@/core/schemas";
import { AppError, type FulfilmentItem, type FulfilmentOrder, type ProviderItemStatus } from "@/server/contracts";
import type { TrackedFulfilmentProvider } from "./submission";
import type {
  PrintOneAddItemRequest,
  PrintOneAddress,
  PrintOneCustomFile,
  PrintOneEnvelope,
  PrintOneErrorBody,
  PrintOneFormat,
  PrintOneItem,
  PrintOneMergeVariables,
  PrintOnePage,
  PrintOneValidateAddressResponse,
  PrintOneWebhookPayload,
} from "./printone-types";

export const PRINTONE_BASE_URL = "https://api.print.one";

/** print.one canvas per product, bleed (35 px = 3 mm) included. help.print.one/designs/specifications */
export const PRINTONE_CANVAS: Record<Format, { format: PrintOneFormat; width: number; height: number }> = {
  a6: { format: "POSTCARD_A6", width: 1819, height: 1311 },
  square: { format: "POSTCARD_SQ15", width: 1819, height: 1819 },
};

/** Env var holding the portal campaign id for each card format. */
export const PRINTONE_CAMPAIGN_ENV: Record<Format, string> = {
  a6: "PRINTONE_CAMPAIGN_A6",
  square: "PRINTONE_CAMPAIGN_SQUARE",
};

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // help.print.one/designs/images
const PNG_SOFT_LIMIT_BYTES = 4 * 1024 * 1024; // larger PNGs (photos) go up as high-quality JPEG to save account storage
const ASPECT_TOLERANCE = 0.02;
const TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const PAGE_SIZE = 200; // v3 list maximum
const MAX_LOOKUP_PAGES = 10;
/** Allowance for clock skew between us and print.one when filtering items by createdAt. */
const LOOKUP_SKEW_MS = 10 * 60 * 1000;
/** submit() never runs after a dispatch checkpoint, but double-checks the last day of items anyway. */
const SUBMIT_LOOKBACK_MS = 25 * 60 * 60 * 1000;

export interface PrintOneDeps {
  apiKey: string;
  /** Which kind of key this is. Orders of the other mode are refused. */
  mode: Mode;
  readBlob(key: string): Promise<Buffer>;
  /** Portal campaign per card format (env PRINTONE_CAMPAIGN_A6 / PRINTONE_CAMPAIGN_SQUARE). */
  campaignIds: Partial<Record<Format, string>>;
  fetch?: typeof fetch;
  baseUrl?: string;
  now?: () => Date;
}

export interface PrintOneProvider extends TrackedFulfilmentProvider {
  readonly name: "printone";
  validateAddress(address: Address): Promise<{ valid: boolean; reason?: string }>;
  /**
   * Delete the print files of our items that print.one has finished with (printed, cancelled or failed)
   * and that were created between `olderThanHours + windowHours` and `olderThanHours` ago (default 96 h
   * and 0.5 h). v3 cannot list custom files, so the file ids travel on the item (merge variable
   * `scpFiles`). Runs from every sweep; the window keeps repeat deletes low.
   */
  purgeOldFiles(opts?: { olderThanHours?: number; windowHours?: number; maxDeletes?: number }): Promise<{ deleted: number }>;
}

/* ------------------------------------------------------------------ pure helpers */

/** Hash of our order ref used in print.one file names. Never the raw ref. */
export function refHashFor(ref: string): string {
  return sha256Hex(ref).slice(0, 24);
}

/** What an operator can search for in the portal: the start of the card's back file name (merge variable `back`). */
export function printoneReferenceFor(ref: string, index: number): string {
  return `scp-${refHashFor(ref)}-${index}-back-`;
}

export function mapPrintOneStatus(status: string | undefined, friendlyStatus?: string): RecipientStatus {
  switch (status) {
    case "order_pdf_delivered":
      return "printed"; // handed to the print house; posted the same working day
    case "order_cancelled":
      return "cancelled";
    case "order_failed":
      return "failed";
  }
  switch (friendlyStatus) {
    case "Sent":
      return "printed";
    case "Cancelled":
      return "cancelled";
    case "Failed":
      return "failed";
    default:
      return "submitted"; // order_created, order_pdf_queued, order_pdf_created, order_scheduled, unknown
  }
}

function itemStatus(item: PrintOneItem): { status: RecipientStatus; raw: string } {
  return { status: mapPrintOneStatus(item.status, item.friendlyStatus), raw: item.status };
}

export function toPrintOneAddress(a: Address): PrintOneAddress {
  const out: PrintOneAddress = {
    name: a.name,
    address: a.line1,
    postalCode: a.postalCode ?? "",
    // print.one has no state field; US/CA/AU need it on the city line.
    city: a.state ? `${a.city} ${a.state}` : a.city,
    country: a.country,
  };
  if (a.line2) out.addressLine2 = a.line2;
  return out;
}

export function encodeProviderOrderId(campaignId: string, itemId: string): string {
  return `${campaignId}:${itemId}`;
}

/** `{campaignId}:{itemId}`; a bare id (pre-v3 record) has no campaign. */
export function decodeProviderOrderId(providerOrderId: string): { campaignId?: string; itemId: string } {
  const at = providerOrderId.indexOf(":");
  return at < 0 ? { itemId: providerOrderId } : { campaignId: providerOrderId.slice(0, at), itemId: providerOrderId.slice(at + 1) };
}

export function printFileName(refHash: string, index: number, side: "front" | "back", data: Buffer, ext: string): string {
  return `scp-${refHash}-${index}-${side}-${sha256Hex(data).slice(0, 12)}.${ext}`;
}

const BACK_NAME_RE = /^scp-([0-9a-f]{24})-(\d+)-back-/;

/** Which of our cards an item is: from its back file name. `unknown` when print.one omitted the variables. */
export function itemIdentity(item: Pick<PrintOneItem, "mergeVariables">): { refHash: string; index: number } | "unknown" | null {
  const vars = item.mergeVariables;
  if (!vars || typeof vars !== "object") return "unknown";
  const m = typeof vars.back === "string" ? BACK_NAME_RE.exec(vars.back) : null;
  return m ? { refHash: m[1], index: Number(m[2]) } : null;
}

/** The item body we send. Shared with scripts/printone-v3-proof.ts so the proof tests exactly this. */
export function buildItemRequest(input: {
  address: Address;
  front: { fileName: string; id?: string };
  back: { fileName: string; id?: string };
  draft?: boolean;
}): PrintOneAddItemRequest {
  const mergeVariables: PrintOneMergeVariables = { front: input.front.fileName, back: input.back.fileName };
  const ids = [input.front.id, input.back.id].filter((id): id is string => Boolean(id));
  if (ids.length) mergeVariables.scpFiles = ids.join(",");
  return { recipient: toPrintOneAddress(input.address), mergeVariables, draft: input.draft ?? false };
}

function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/* ------------------------------------------------------------------ artwork */

export interface Artwork {
  data: Buffer;
  ext: "png" | "jpg";
  contentType: string;
}

/** Normalise one of our print PNGs to print.one's exact canvas. Fronts may be rotated; backs never. */
export async function prepareArtwork(input: Buffer, format: Format, side: "front" | "back"): Promise<Artwork> {
  const canvas = PRINTONE_CANVAS[format];
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new AppError("fulfilment_error", `Print file (${side}) is not a readable image.`, { retryable: false });
  }
  let w = meta.width ?? 0;
  let h = meta.height ?? 0;
  const rotate = canvas.width > canvas.height && h > w;
  if (rotate && side === "back") {
    throw new AppError("fulfilment_error", "Print back must be landscape: print.one's address zone is on the right of a landscape back.", {
      retryable: false,
      details: { width: w, height: h },
    });
  }
  if (rotate) [w, h] = [h, w];
  const want = canvas.width / canvas.height;
  if (!w || !h || Math.abs(w / h - want) / want > ASPECT_TOLERANCE) {
    throw new AppError("fulfilment_error", `Print file (${side}) has the wrong aspect ratio for ${canvas.format}.`, {
      retryable: false,
      details: { width: w, height: h, expected: [canvas.width, canvas.height] },
    });
  }

  const exact = !rotate && w === canvas.width && h === canvas.height && meta.format === "png" && !meta.hasAlpha;
  if (exact && input.length <= PNG_SOFT_LIMIT_BYTES) return { data: input, ext: "png", contentType: "image/png" };

  let img = sharp(input);
  if (rotate) img = img.rotate(90);
  img = img
    .resize(canvas.width, canvas.height, { fit: "fill" })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb");
  const pngOut = await img.clone().png({ compressionLevel: 9 }).toBuffer();
  if (pngOut.length <= PNG_SOFT_LIMIT_BYTES) return { data: pngOut, ext: "png", contentType: "image/png" };
  const jpgOut = await img.jpeg({ quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
  if (jpgOut.length > MAX_UPLOAD_BYTES) {
    throw new AppError("fulfilment_error", `Print file (${side}) exceeds print.one's 10 MB limit.`, { retryable: false });
  }
  return { data: jpgOut, ext: "jpg", contentType: "image/jpeg" };
}

/* ------------------------------------------------------------------ http */

export interface CallResult<T> {
  ok: boolean;
  status: number;
  body: T | PrintOneErrorBody | null;
}

type CallOptions = { query?: Record<string, string>; json?: unknown; form?: FormData; timeoutMs?: number };

function errorMessages(body: PrintOneErrorBody | null): string[] {
  if (!body) return [];
  const out: string[] = [];
  if (Array.isArray(body.message)) out.push(...body.message.map(String));
  else if (typeof body.message === "string") out.push(body.message);
  for (const e of Array.isArray(body.errors) ? body.errors : []) if (typeof e?.message === "string") out.push(e.message);
  return out;
}

function errorCodes(body: PrintOneErrorBody | null): string[] {
  if (!body) return [];
  const codes = body.code !== undefined ? [String(body.code)] : [];
  for (const e of Array.isArray(body.errors) ? body.errors : []) if (e?.code !== undefined) codes.push(String(e.code));
  return codes;
}

const ADDRESS_HINT_RE = /recipient|address|postal|post ?code|zip|house ?number|street|city|country/i;
// 10004 RecipientAddressInvalid, 10005 AddressValidation, 10012 ObjectMissingRequiredFields (recipient), 10017 CountryNotSupported
const ADDRESS_ERROR_CODES = new Set(["10004", "10005", "10012", "10017"]);

function toAppError(op: string, res: CallResult<unknown>, recipientIndex?: number): AppError {
  const body = (res.body ?? null) as PrintOneErrorBody | null;
  const messages = errorMessages(body).slice(0, 5).map((m) => m.slice(0, 300));
  const codes = errorCodes(body);
  const details = { op, httpStatus: res.status, printoneCode: codes[0], printoneCodes: codes.slice(0, 5), messages };
  const isAddress =
    recipientIndex !== undefined &&
    (res.status === 400 || res.status === 422) &&
    (codes.some((c) => ADDRESS_ERROR_CODES.has(c)) || (!codes.length && messages.some((m) => ADDRESS_HINT_RE.test(m))));
  if (isAddress) {
    return new AppError("address_invalid", `print.one rejected the address of recipient ${recipientIndex}.`, {
      status: 422,
      field: `recipients.${recipientIndex}.address`,
      hint: "Check street + house number, postal code and city.",
      retryable: false,
      details,
    });
  }
  const retryable = res.status === 0 || res.status === 408 || res.status === 429 || res.status >= 500;
  const hint = res.status === 401 || res.status === 403
    ? "Check PRINTONE_LIVE_API_KEY and that the account has v3 campaign access."
    : codes.includes("10048") ? "Start the print.one campaign in the portal." : undefined;
  return new AppError("fulfilment_error", `print.one ${op} failed (HTTP ${res.status || "network"}).`, {
    status: 502,
    retryable,
    hint,
    details,
  });
}

/** v3 wraps single resources in `{ data }`; tolerate a bare body too. */
function unwrap<T>(body: unknown): T | null {
  if (!body || typeof body !== "object") return null;
  return ("data" in body ? (body as PrintOneEnvelope<T>).data : body) as T;
}

/** Thin v3 client. Exported for scripts/printone-v3-proof.ts. */
export function createPrintOneClient(opts: { apiKey: string; fetch?: typeof fetch; baseUrl?: string }) {
  const doFetch = opts.fetch ?? fetch;
  const base = (opts.baseUrl ?? PRINTONE_BASE_URL).replace(/\/$/, "");
  const seg = encodeURIComponent;

  async function raw(method: string, path: string, o: CallOptions = {}): Promise<Response | null> {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(o.query ?? {})) url.searchParams.set(k, v);
    const headers: Record<string, string> = { "x-api-key": opts.apiKey, accept: "application/json" };
    let body: BodyInit | undefined;
    if (o.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(o.json);
    } else if (o.form) {
      body = o.form;
    }
    try {
      return await doFetch(url.toString(), { method, headers, body, signal: AbortSignal.timeout(externalTimeout(o.timeoutMs ?? TIMEOUT_MS)) });
    } catch {
      return null;
    }
  }

  async function call<T>(method: string, path: string, o: CallOptions = {}): Promise<CallResult<T>> {
    const res = await raw(method, path, o);
    if (!res) return { ok: false, status: 0, body: null };
    const text = await res.text().catch(() => "");
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text.slice(0, 300) };
      }
    }
    return { ok: res.ok, status: res.status, body: parsed as T };
  }

  const item = (campaignId: string, itemId: string) => `/v3/campaigns/${seg(campaignId)}/items/${seg(itemId)}`;

  return {
    call,
    getCampaign: (campaignId: string) => call<unknown>("GET", `/v3/campaigns/${seg(campaignId)}`),
    uploadFile(name: string, art: Artwork) {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(art.data)], { type: art.contentType }), name);
      return call<unknown>("POST", "/v3/custom-files", { form, timeoutMs: UPLOAD_TIMEOUT_MS });
    },
    deleteFile: (fileId: string) => call<unknown>("DELETE", `/v3/custom-files/${seg(fileId)}`),
    addItem: (campaignId: string, req: PrintOneAddItemRequest) =>
      call<unknown>("POST", `/v3/campaigns/${seg(campaignId)}/items`, { json: req }),
    listItems: (campaignId: string, query: Record<string, string>) =>
      call<PrintOnePage<PrintOneItem>>("GET", `/v3/campaigns/${seg(campaignId)}/items`, { query }),
    getItem: (campaignId: string, itemId: string) => call<unknown>("GET", item(campaignId, itemId)),
    cancelItem: (campaignId: string, itemId: string) => call<unknown>("POST", `${item(campaignId, itemId)}/cancel`),
    /** PDF bytes, or null with the HTTP status (404 while print.one is still rendering). */
    async previewItem(campaignId: string, itemId: string): Promise<{ status: number; pdf: Buffer | null }> {
      const res = await raw("GET", `${item(campaignId, itemId)}/preview`, { query: { inline: "false" }, timeoutMs: UPLOAD_TIMEOUT_MS });
      if (!res) return { status: 0, pdf: null };
      if (!res.ok) return { status: res.status, pdf: null };
      return { status: res.status, pdf: Buffer.from(await res.arrayBuffer()) };
    },
  };
}

export type PrintOneClient = ReturnType<typeof createPrintOneClient>;

/** Upload one print file. A 409 means a file with this content-hashed name already exists, so reuse it. */
export async function uploadPrintFile(client: PrintOneClient, name: string, art: Artwork): Promise<{ fileName: string; id?: string }> {
  const res = await client.uploadFile(name, art);
  if (res.status === 409) return { fileName: name };
  if (!res.ok) throw toAppError("file upload", res);
  const file = unwrap<PrintOneCustomFile>(res.body);
  return { fileName: file?.fileName || name, id: typeof file?.id === "string" ? file.id : undefined };
}

/* ------------------------------------------------------------------ provider */

const FILE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function createPrintOneProvider(deps: PrintOneDeps): PrintOneProvider {
  const client = createPrintOneClient({ apiKey: deps.apiKey, fetch: deps.fetch, baseUrl: deps.baseUrl });
  const now = deps.now ?? (() => new Date());
  const campaigns = () => [...new Set(Object.values(deps.campaignIds).filter((id): id is string => Boolean(id)))];

  function campaignFor(format: Format): string {
    const id = deps.campaignIds[format];
    if (id) return id;
    throw new AppError("fulfilment_error", `No print.one campaign is configured for ${format} cards.`, {
      status: 503,
      retryable: true,
      hint: `Set ${PRINTONE_CAMPAIGN_ENV[format]} to the campaign id from the print.one portal.`,
    });
  }

  async function readArtwork(key: string, format: Format, side: "front" | "back"): Promise<Artwork> {
    let raw: Buffer;
    try {
      raw = await deps.readBlob(key);
    } catch {
      throw new AppError("fulfilment_error", `Print file (${side}) could not be read from storage.`, { retryable: true });
    }
    return prepareArtwork(raw, format, side);
  }

  /** Our items in a campaign created at or after `since`. `complete` is false when the scan was cut short or ambiguous. */
  async function scanItems(campaignId: string, since: Date, refHash: string) {
    const ours: Array<{ item: PrintOneItem; index: number }> = [];
    let unknown = false;
    for (let page = 1; page <= MAX_LOOKUP_PAGES; page++) {
      const res = await client.listItems(campaignId, {
        "filter.draft": "$eq:false",
        "filter.createdAt": `$gte:${since.toISOString()}`,
        sortBy: "createdAt:ASC",
        limit: String(PAGE_SIZE),
        page: String(page),
      });
      if (!res.ok) throw toAppError("item lookup", res);
      const body = res.body as PrintOnePage<PrintOneItem> | null;
      if (!body || !Array.isArray(body.data)) {
        throw new AppError("fulfilment_error", "The print.one item lookup returned no list.", { status: 502, retryable: true });
      }
      for (const item of body.data) {
        const identity = itemIdentity(item);
        if (identity === "unknown") unknown = true;
        else if (identity?.refHash === refHash) ours.push({ item, index: identity.index });
      }
      const pages = body.meta?.totalPages ?? 1;
      if (page >= pages || body.data.length < PAGE_SIZE) return { ours, complete: !unknown };
    }
    return { ours, complete: false };
  }

  async function resolveItem(providerOrderId: string, op: string): Promise<{ campaignId: string; item: PrintOneItem }> {
    const { campaignId, itemId } = decodeProviderOrderId(providerOrderId);
    let last: CallResult<unknown> = { ok: false, status: 404, body: null };
    for (const candidate of campaignId ? [campaignId] : campaigns()) {
      const res = await client.getItem(candidate, itemId);
      if (res.ok) {
        const item = unwrap<PrintOneItem>(res.body);
        if (item?.id) return { campaignId: candidate, item };
        throw new AppError("fulfilment_error", `print.one ${op} returned no item.`, { status: 502, retryable: true });
      }
      last = res;
      if (res.status !== 404) break;
    }
    throw toAppError(op, last);
  }

  const provider: PrintOneProvider = {
    name: "printone",
    tracksDispatch: true,

    async lookupSubmission({ mode, ref, index, dispatchedAt }) {
      if (mode !== deps.mode) return undefined;
      const ids = campaigns();
      if (!ids.length) return undefined;
      const refHash = refHashFor(ref);
      const since = new Date(dispatchedAt.getTime() - LOOKUP_SKEW_MS);
      const matches: Array<{ campaignId: string; item: PrintOneItem }> = [];
      let complete = true;
      for (const campaignId of ids) {
        const scan = await scanItems(campaignId, since, refHash);
        complete &&= scan.complete;
        for (const { item, index: i } of scan.ours) {
          if (i === index && itemStatus(item).status !== "failed") matches.push({ campaignId, item });
        }
      }
      if (matches.length === 1 && matches[0].item.id) {
        const { campaignId, item } = matches[0];
        return { recipientIndex: index, providerOrderId: encodeProviderOrderId(campaignId, item.id), ...itemStatus(item) };
      }
      if (matches.length || !complete) return undefined;
      return null;
    },

    async submit(order: FulfilmentOrder, beforeDispatch): Promise<ProviderItemStatus[]> {
      if (order.mode !== "live" || deps.mode !== "live") {
        throw new AppError("fulfilment_error", "The print.one adapter only submits live orders with the live configuration.", { retryable: false });
      }
      const campaignId = campaignFor(order.format);
      const refHash = refHashFor(order.ref);

      // What print.one already has for this ref, per recipient index.
      const scan = await scanItems(campaignId, new Date(now().getTime() - SUBMIT_LOOKBACK_MS), refHash);
      if (!scan.complete) {
        throw new AppError("fulfilment_error", "print.one's item list was too long or incomplete to rule out a duplicate.", {
          status: 503,
          retryable: true,
        });
      }
      const existing = new Map<number, PrintOneItem>();
      for (const { item, index } of scan.ours) {
        if (itemStatus(item).status === "failed") continue;
        const seen = existing.get(index);
        if (!seen || item.status === "order_cancelled") existing.set(index, item);
      }

      const results: ProviderItemStatus[] = [];
      const todo: FulfilmentItem[] = [];
      for (const item of order.items) {
        const found = existing.get(item.recipientIndex);
        if (found) results.push({ recipientIndex: item.recipientIndex, providerOrderId: encodeProviderOrderId(campaignId, found.id), ...itemStatus(found) });
        else todo.push(item);
      }

      for (const item of todo) {
        // One front per card: files are deleted per item once that item is done (purgeOldFiles).
        const frontArt = await readArtwork(item.frontKey, order.format, "front");
        const backArt = await readArtwork(item.backKey, order.format, "back");
        const front = await uploadPrintFile(client, printFileName(refHash, item.recipientIndex, "front", frontArt.data, frontArt.ext), frontArt);
        const back = await uploadPrintFile(client, printFileName(refHash, item.recipientIndex, "back", backArt.data, backArt.ext), backArt);
        if (!BACK_NAME_RE.test(back.fileName)) {
          throw new AppError("fulfilment_error", "print.one renamed the uploaded back file; the item could not be identified later.", {
            status: 502,
            retryable: false,
          });
        }

        await beforeDispatch?.(item.recipientIndex);
        const res = await client.addItem(campaignId, buildItemRequest({ address: item.address, front, back }));
        if (!res.ok) {
          // A definite rejection created nothing, so the files are unused. After a lost response they may be in use.
          if (res.status >= 400 && res.status < 500) {
            for (const id of [front.id, back.id]) if (id) await client.deleteFile(id).catch(() => undefined);
          }
          throw toAppError("item create", res, item.recipientIndex);
        }
        const created = unwrap<PrintOneItem>(res.body);
        if (!created?.id) throw new AppError("fulfilment_error", "print.one created an item without an id.", { status: 502, retryable: true });
        results.push({ recipientIndex: item.recipientIndex, providerOrderId: encodeProviderOrderId(campaignId, created.id), ...itemStatus(created) });
      }
      return results.sort((a, b) => a.recipientIndex - b.recipientIndex);
    },

    async cancel(providerOrderId: string) {
      const { campaignId, item } = await resolveItem(providerOrderId, "cancel lookup");
      const res = await client.cancelItem(campaignId, item.id);
      if (res.ok) return { cancelled: true };
      if (res.status === 400 || res.status === 409 || res.status === 412) return { cancelled: false };
      throw toAppError("cancel", res);
    },

    async status(providerOrderId: string) {
      const { item } = await resolveItem(providerOrderId, "status");
      return itemStatus(item);
    },

    async validateAddress(address: Address) {
      const res = await client.call<PrintOneValidateAddressResponse>("POST", "/v3/address/validate", {
        json: { country: address.country, postalCode: address.postalCode ?? "", address: address.line1, city: address.city },
      });
      if (res.status === 404) return { valid: false, reason: "country_not_supported" };
      // Fails open: address validation is a premium feature and may answer 403 on our plan.
      if (!res.ok || !res.body) return { valid: true, reason: "validation_unavailable" };
      const env = res.body as PrintOneValidateAddressResponse & PrintOneValidateAddressResponse["data"];
      const data = env.data ?? env;
      if (data.valid) return { valid: true };
      const err = data.error;
      const reason = typeof err === "string" ? err : err?.message ?? "address_invalid";
      return { valid: false, reason: String(reason).slice(0, 200) };
    },

    async purgeOldFiles(opts = {}) {
      const to = now().getTime() - (opts.olderThanHours ?? 96) * 3_600_000;
      const from = to - (opts.windowHours ?? 0.5) * 3_600_000;
      const maxDeletes = opts.maxDeletes ?? 100; // print.one allows 150 requests / 10 min per endpoint
      let deleted = 0;
      for (const campaignId of campaigns()) {
        const res = await client.listItems(campaignId, {
          "filter.draft": "$eq:false",
          "filter.createdAt": `$btw:${new Date(from).toISOString()},${new Date(to).toISOString()}`,
          sortBy: "createdAt:ASC",
          limit: String(PAGE_SIZE),
        });
        if (!res.ok) throw toAppError("item list", res);
        for (const item of (res.body as PrintOnePage<PrintOneItem>).data ?? []) {
          if (itemStatus(item).status === "submitted" || itemIdentity(item) === null) continue;
          const files = item.mergeVariables?.scpFiles;
          if (typeof files !== "string") continue;
          for (const id of files.split(",")) {
            if (deleted >= maxDeletes) return { deleted };
            if (!FILE_ID_RE.test(id)) continue;
            const del = await client.deleteFile(id);
            if (del.ok) deleted += 1;
            else if (del.status !== 404 && del.status !== 412) throw toAppError("file delete", del);
          }
        }
      }
      return { deleted };
    },
  };
  return provider;
}

/* ------------------------------------------------------------------ webhooks */

export type WebhookUpdate = { providerOrderId: string; status: RecipientStatus; mode?: Mode };

/**
 * print.one signs each webhook: header `x-webhook-hmac-sha256` = base64(HMAC-SHA256(rawBody, secret)).
 * The v3 spec documents the header and the order_status_update body (`data` = the item); the algorithm
 * is the one in @print-one/print-one-js `isValidWebhook`. Webhooks are a premium feature: without them
 * the sweep polls item status, so this route only has to answer safely.
 */
export function createPrintoneWebhookHandler(opts: { secret: string | undefined }) {
  return async function handle(rawBody: string, headers: Headers): Promise<WebhookUpdate[]> {
    if (!opts.secret) {
      throw new AppError("fulfilment_error", "print.one webhook secret is not configured.", { status: 503, retryable: true });
    }
    const given = headers.get("x-webhook-hmac-sha256") ?? "";
    const expected = createHmac("sha256", opts.secret).update(rawBody, "utf8").digest("base64");
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    if (!given || a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError("validation_failed", "Invalid print.one webhook signature.", { status: 401 });
    }
    let payload: PrintOneWebhookPayload;
    try {
      payload = JSON.parse(rawBody) as PrintOneWebhookPayload;
    } catch {
      throw new AppError("validation_failed", "Malformed print.one webhook body.", { status: 400 });
    }
    const event = payload.event ?? headers.get("x-webhook-event");
    if (event !== "order_status_update") return [];
    const data = payload.data as Partial<PrintOneItem> & { isBillable?: unknown };
    if (!data?.id || typeof data.status !== "string" || data.draft === true) return [];
    const status = mapPrintOneStatus(data.status, typeof data.friendlyStatus === "string" ? data.friendlyStatus : undefined);
    if (typeof data.campaignId === "string" && data.campaignId) {
      // Campaign items are only ever created by the live adapter.
      return [{ providerOrderId: encodeProviderOrderId(data.campaignId, data.id), status, mode: "live" }];
    }
    const mode = typeof data.isBillable === "boolean" ? (data.isBillable ? "live" : "test") : undefined;
    return [{ providerOrderId: data.id, status, mode }];
  };
}

/** Route-facing handler using PRINTONE_WEBHOOK_SECRET. Returns only ids + statuses (no PII). */
export function printoneWebhookHandler(rawBody: string, headers: Headers): Promise<WebhookUpdate[]> {
  return createPrintoneWebhookHandler({ secret: process.env.PRINTONE_WEBHOOK_SECRET })(rawBody, headers);
}

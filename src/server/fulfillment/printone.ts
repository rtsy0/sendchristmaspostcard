/**
 * print.one fulfilment adapter (https://print.one, API https://api.print.one).
 *
 * HOW OUR ARTWORK REACHES THE PRINTER (decision, 2026-12-03)
 * print.one has no "upload a print-ready PDF per order" endpoint. Every order references an HTML
 * template (`templateId`) whose pages may contain merge variables. Images can be personalised per
 * order either (a) by an external image URL in a merge variable, or (b) by a file uploaded to the
 * account's custom-file storage and referenced with the `{{{file <var>}}}` helper.
 * We use (b), the option print.one documents as "the safest method":
 *   1. Once per format we ensure a template `scp-fullbleed-{a6|square}-v1` exists whose front page is
 *      `<img src="{{{file front}}}">` and whose back page is `<img src="{{{file back}}}">`, each
 *      stretched to the full page (the page already includes the 3 mm bleed).
 *   2. Per order we upload our own full-bleed front PNG (once, shared by all recipients) and one
 *      back PNG per recipient via POST /v2/customfiles, normalised to print.one's exact canvas
 *      (A6 1819×1311 px, SQ15 1819×1819 px, sRGB, no alpha, max 10 MB).
 *   3. We create one print.one order per recipient: POST /v2/orders with the template, the
 *      recipient address and mergeVariables {front, back} = the uploaded file names.
 *   print.one overlays the delivery address, postage and barcodes on the reserved zone of the back
 *   (see docs/printone.md for the exact zone), so our back render must leave that zone blank.
 * Why not (a): our print files live in a private blob store; (a) would need public, unauthenticated
 * URLs reachable by print.one's renderer, and any non-2xx makes the order fail.
 *
 * IDEMPOTENCY: every order carries billingId = scp-{mode}-{sha256(ref)[0:24]} (never the raw ref,
 * which is a bearer secret). Before creating anything we list our orders by that billingId and
 * reuse existing ones per recipient (the recipient index is encoded in the back file name).
 * Creates also send an `Idempotency-Key` header (print.one keeps them 24 h).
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
  PrintOneAddress,
  PrintOneCreateOrderRequest,
  PrintOneCreateTemplateRequest,
  PrintOneCustomFile,
  PrintOneErrorBody,
  PrintOneFinish,
  PrintOneFormat,
  PrintOneOrder,
  PrintOnePaginated,
  PrintOneTemplate,
  PrintOneValidateAddressResponse,
  PrintOneWebhookPayload,
} from "./printone-types";

export const PRINTONE_BASE_URL = "https://api.print.one";

/** print.one canvas per product, bleed (35 px = 3 mm) included. help.print.one/designs/specifications */
export const PRINTONE_CANVAS: Record<Format, { format: PrintOneFormat; width: number; height: number }> = {
  a6: { format: "POSTCARD_A6", width: 1819, height: 1311 },
  square: { format: "POSTCARD_SQ15", width: 1819, height: 1819 },
};

const TEMPLATE_VERSION = "v1";
const TEMPLATE_LABEL = "sendchristmaspostcard";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // help.print.one/designs/images
const PNG_SOFT_LIMIT_BYTES = 4 * 1024 * 1024; // larger PNGs (photos) go up as high-quality JPEG to save account storage (250 MB)
const ASPECT_TOLERANCE = 0.02;
const TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 60_000;

export interface PrintOneDeps {
  apiKey: string;
  /** Which kind of key this is. Orders of the other mode are refused. */
  mode: Mode;
  readBlob(key: string): Promise<Buffer>;
  fetch?: typeof fetch;
  baseUrl?: string;
  /** Pre-created template ids (env PRINTONE_TEMPLATE_A6 / PRINTONE_TEMPLATE_SQ15). Otherwise ensured by name. */
  templateIds?: Partial<Record<Format, string>>;
  finish?: PrintOneFinish;
}

export interface PrintOneProvider extends TrackedFulfilmentProvider {
  readonly name: "printone";
  validateAddress(address: Address): Promise<{ valid: boolean; reason?: string }>;
  /**
   * Delete our uploaded print files (`scp-*`) older than `olderThanHours` (default 96 h, i.e. well after
   * the next 06:00 print run). print.one accounts have 250 MB of file storage by default. Run from the daily cron.
   */
  purgeOldFiles(opts?: { olderThanHours?: number; maxDeletes?: number }): Promise<{ deleted: number }>;
}

/* ------------------------------------------------------------------ pure helpers */

export function billingIdFor(mode: Mode, ref: string): string {
  return `scp-${mode}-${sha256Hex(ref).slice(0, 24)}`;
}

export function mapPrintOneStatus(status: string): RecipientStatus {
  switch (status) {
    case "order_pdf_delivered":
      return "printed"; // handed to the print house; posted with PostNL the same working day
    case "order_cancelled":
      return "cancelled";
    case "order_failed":
      return "failed";
    default:
      return "submitted"; // order_created, order_pdf_queued, order_pdf_created, order_scheduled, unknown
  }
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

function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

const BACK_INDEX_RE = /-(\d+)-back-/;

function templateHtml(variable: "front" | "back"): string {
  return (
    `<div style="position:absolute;left:0;top:0;right:0;bottom:0;margin:0;padding:0;overflow:hidden">` +
    `<img src="{{{file ${variable}}}}" alt="" style="display:block;width:100%;height:100%;object-fit:fill;margin:0;padding:0;border:0">` +
    `</div>`
  );
}

/* ------------------------------------------------------------------ artwork */

interface Artwork {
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

interface CallResult<T> {
  ok: boolean;
  status: number;
  body: T | PrintOneErrorBody | null;
}

function errorMessages(body: PrintOneErrorBody | null): string[] {
  if (!body) return [];
  if (Array.isArray(body.message)) return body.message.map(String);
  if (typeof body.message === "string") return [body.message];
  return [];
}

const ADDRESS_HINT_RE = /recipient|address|postal|post ?code|zip|house ?number|street|city|country/i;
const ADDRESS_ERROR_CODES = new Set(["10004"]);

function toAppError(op: string, res: CallResult<unknown>, recipientIndex?: number): AppError {
  const body = (res.body ?? null) as PrintOneErrorBody | null;
  const messages = errorMessages(body).slice(0, 5).map((m) => m.slice(0, 300));
  const code = body?.code !== undefined ? String(body.code) : undefined;
  const details = { op, httpStatus: res.status, printoneCode: code, messages };
  const isAddress =
    recipientIndex !== undefined &&
    (res.status === 400 || res.status === 422) &&
    ((code !== undefined && ADDRESS_ERROR_CODES.has(code)) || messages.some((m) => ADDRESS_HINT_RE.test(m)));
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
  const hint = res.status === 401 || res.status === 403 ? "Check the PRINTONE_*_API_KEY configuration." : undefined;
  return new AppError("fulfilment_error", `print.one ${op} failed (HTTP ${res.status || "network"}).`, {
    status: 502,
    retryable,
    hint,
    details,
  });
}

/* ------------------------------------------------------------------ provider */

export function createPrintOneProvider(deps: PrintOneDeps): PrintOneProvider {
  const doFetch = deps.fetch ?? fetch;
  const base = (deps.baseUrl ?? PRINTONE_BASE_URL).replace(/\/$/, "");
  const finish = deps.finish ?? "GLOSSY";
  const templateCache = new Map<Format, Promise<string>>();

  async function call<T>(
    method: string,
    path: string,
    opts: { query?: Record<string, string>; json?: unknown; form?: FormData; headers?: Record<string, string>; timeoutMs?: number } = {},
  ): Promise<CallResult<T>> {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
    const headers: Record<string, string> = { "x-api-key": deps.apiKey, accept: "application/json", ...opts.headers };
    let body: BodyInit | undefined;
    if (opts.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(opts.json);
    } else if (opts.form) {
      body = opts.form;
    }
    let res: Response;
    try {
      res = await doFetch(url.toString(), { method, headers, body, signal: AbortSignal.timeout(externalTimeout(opts.timeoutMs ?? TIMEOUT_MS)) });
    } catch {
      return { ok: false, status: 0, body: null };
    }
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

  async function ensureTemplate(format: Format): Promise<string> {
    const configured = deps.templateIds?.[format];
    if (configured) return configured;
    let pending = templateCache.get(format);
    if (!pending) {
      pending = findOrCreateTemplate(format);
      templateCache.set(format, pending);
      pending.catch(() => templateCache.delete(format));
    }
    return pending;
  }

  async function findOrCreateTemplate(format: Format): Promise<string> {
    const canvas = PRINTONE_CANVAS[format];
    const name = `scp-fullbleed-${format}-${TEMPLATE_VERSION}`;
    const found = await call<PrintOnePaginated<PrintOneTemplate>>("GET", "/v2/templates", { query: { "filter.name": `$eq:${name}`, limit: "10" } });
    if (!found.ok) throw toAppError("template lookup", found);
    const existing = (found.body as PrintOnePaginated<PrintOneTemplate>).data?.find((t) => t.name === name && t.format === canvas.format);
    if (existing) return existing.id;
    const req: PrintOneCreateTemplateRequest = {
      name,
      format: canvas.format,
      labels: [TEMPLATE_LABEL],
      pages: [{ content: templateHtml("front") }, { content: templateHtml("back") }],
    };
    const created = await call<PrintOneTemplate>("POST", "/v2/templates", { json: req });
    if (!created.ok) throw toAppError("template create", created);
    return (created.body as PrintOneTemplate).id;
  }

  async function upload(name: string, art: Artwork): Promise<string> {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(art.data)], { type: art.contentType }), name);
    const res = await call<PrintOneCustomFile>("POST", "/v2/customfiles", { form, timeoutMs: UPLOAD_TIMEOUT_MS });
    if (!res.ok) throw toAppError("file upload", res);
    return (res.body as PrintOneCustomFile).fileName || name;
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

  async function listExisting(billingId: string): Promise<PrintOnePaginated<PrintOneOrder>> {
    const res = await call<PrintOnePaginated<PrintOneOrder>>("GET", "/v2/orders", {
      query: { "filter.billingId": `$eq:${billingId}`, limit: "200" },
    });
    if (!res.ok) throw toAppError("order lookup", res);
    if (!res.body || !("data" in res.body) || !Array.isArray(res.body.data)) {
      throw new AppError("fulfilment_error", "The order lookup returned no list.", { retryable: true });
    }
    return res.body;
  }

  function indexOf(o: PrintOneOrder): number | null {
    const back = o.mergeVariables?.back;
    const m = typeof back === "string" ? BACK_INDEX_RE.exec(back) : null;
    return m ? Number(m[1]) : null;
  }

  const provider: PrintOneProvider = {
    name: "printone",
    tracksDispatch: true,

    async lookupSubmission({ mode, ref, index }) {
      if (mode !== deps.mode) return undefined;
      const { data, total, pages } = await listExisting(billingIdFor(mode, ref));
      const matches = data.filter((order) => indexOf(order) === index && order.status !== "order_failed");
      if (matches.length === 1 && matches[0].id) {
        const { id, status } = matches[0];
        return { recipientIndex: index, providerOrderId: id, status: mapPrintOneStatus(status), raw: status };
      }
      if (matches.length || (total ?? 0) > data.length || (pages ?? 0) > 1 || data.length >= 200
          || data.some((order) => indexOf(order) === null)) return undefined;
      return null;
    },

    async submit(order: FulfilmentOrder, beforeDispatch): Promise<ProviderItemStatus[]> {
      if (order.mode !== "live" || deps.mode !== "live") {
        throw new AppError("fulfilment_error", "The print.one adapter only submits live orders with the live configuration.", { retryable: false });
      }
      const billingId = billingIdFor(order.mode, order.ref);
      const refHash = billingId.slice(`scp-${order.mode}-`.length);

      // Group what print.one already has for this ref, per recipient index.
      const byIndex = new Map<number, { live?: PrintOneOrder; failed: number }>();
      for (const o of (await listExisting(billingId)).data) {
        const idx = indexOf(o);
        if (idx === null) continue;
        const slot = byIndex.get(idx) ?? { failed: 0 };
        if (o.status === "order_failed") slot.failed += 1;
        else if (!slot.live || o.status === "order_cancelled") slot.live = o;
        byIndex.set(idx, slot);
      }

      const results: ProviderItemStatus[] = [];
      const todo: FulfilmentItem[] = [];
      for (const item of order.items) {
        const live = byIndex.get(item.recipientIndex)?.live;
        if (live) results.push({ recipientIndex: item.recipientIndex, providerOrderId: live.id, status: mapPrintOneStatus(live.status), raw: live.status });
        else todo.push(item);
      }
      if (todo.length === 0) return sortByIndex(results);

      const templateId = await ensureTemplate(order.format);
      const frontNames = new Map<string, string>();
      for (const item of todo) {
        let frontName = frontNames.get(item.frontKey);
        if (!frontName) {
          const front = await readArtwork(item.frontKey, order.format, "front");
          frontName = await upload(`scp-${refHash}-front-${sha256Hex(front.data).slice(0, 12)}.${front.ext}`, front);
          frontNames.set(item.frontKey, frontName);
        }
        const back = await readArtwork(item.backKey, order.format, "back");
        const backName = await upload(`scp-${refHash}-${item.recipientIndex}-back-${sha256Hex(back.data).slice(0, 12)}.${back.ext}`, back);

        const req: PrintOneCreateOrderRequest = {
          recipient: toPrintOneAddress(item.address),
          templateId,
          finish,
          mergeVariables: { front: frontName, back: backName },
          billingId,
        };
        const attempt = byIndex.get(item.recipientIndex)?.failed ?? 0;
        await beforeDispatch?.(item.recipientIndex);
        const res = await call<PrintOneOrder>("POST", "/v2/orders", {
          json: req,
          headers: { "Idempotency-Key": `${billingId}-${item.recipientIndex}-a${attempt}` },
        });
        if (!res.ok) throw toAppError("order create", res, item.recipientIndex);
        const created = res.body as PrintOneOrder;
        results.push({ recipientIndex: item.recipientIndex, providerOrderId: created.id, status: mapPrintOneStatus(created.status), raw: created.status });
      }
      return sortByIndex(results);
    },

    async cancel(providerOrderId: string) {
      const res = await call<PrintOneOrder>("POST", `/v2/orders/${encodeURIComponent(providerOrderId)}/cancel`);
      if (res.ok) return { cancelled: true };
      if (res.status === 400 || res.status === 409 || res.status === 412) return { cancelled: false };
      throw toAppError("cancel", res);
    },

    async status(providerOrderId: string) {
      const res = await call<PrintOneOrder>("GET", `/v2/orders/${encodeURIComponent(providerOrderId)}`);
      if (!res.ok) throw toAppError("status", res);
      const o = res.body as PrintOneOrder;
      return { status: mapPrintOneStatus(o.status), raw: o.status };
    },

    async validateAddress(address: Address) {
      const res = await call<PrintOneValidateAddressResponse>("POST", "/v3/address/validate", {
        json: { country: address.country, postalCode: address.postalCode ?? "", address: address.line1, city: address.city },
      });
      if (res.status === 404) return { valid: false, reason: "country_not_supported" };
      if (!res.ok || !res.body) return { valid: true, reason: "validation_unavailable" };
      const env = res.body as PrintOneValidateAddressResponse & PrintOneValidateAddressResponse["data"];
      const data = env.data ?? env;
      if (data.valid) return { valid: true };
      const err = data.error;
      const reason = typeof err === "string" ? err : err?.message ?? "address_invalid";
      return { valid: false, reason: String(reason).slice(0, 200) };
    },

    async purgeOldFiles(opts = {}) {
      const cutoff = Date.now() - (opts.olderThanHours ?? 96) * 3_600_000;
      const maxDeletes = opts.maxDeletes ?? 100; // print.one allows 150 requests / 10 min per endpoint
      const res = await call<PrintOnePaginated<PrintOneCustomFile>>("GET", "/v2/customfiles", {
        query: { sortBy: "createdAt:ASC", limit: "100" },
      });
      if (!res.ok) throw toAppError("file list", res);
      let deleted = 0;
      for (const f of (res.body as PrintOnePaginated<PrintOneCustomFile>).data ?? []) {
        if (deleted >= maxDeletes) break;
        const created = Date.parse(f.createdAt);
        if (!f.fileName?.startsWith("scp-") || !(created < cutoff)) continue;
        const del = await call("DELETE", `/v2/customfiles/${encodeURIComponent(f.id)}`);
        if (!del.ok) throw toAppError("file delete", del);
        deleted += 1;
      }
      return { deleted };
    },
  };
  return provider;
}

function sortByIndex(r: ProviderItemStatus[]): ProviderItemStatus[] {
  return r.sort((a, b) => a.recipientIndex - b.recipientIndex);
}

/* ------------------------------------------------------------------ webhooks */

export type WebhookUpdate = { providerOrderId: string; status: RecipientStatus };

/**
 * print.one signs each webhook: header `x-webhook-hmac-sha256` = base64(HMAC-SHA256(rawBody, secret))
 * (same algorithm as @print-one/print-one-js `isValidWebhook`). The secret is per account
 * (portal → Integrate → Webhooks, or POST /v2/webhooks/secret).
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
    const data = payload.data as Partial<PrintOneOrder> | undefined;
    if (!data?.id || typeof data.status !== "string") return [];
    return [{ providerOrderId: data.id, status: mapPrintOneStatus(data.status) }];
  };
}

/** Route-facing handler using PRINTONE_WEBHOOK_SECRET. Returns only ids + statuses (no PII). */
export function printoneWebhookHandler(rawBody: string, headers: Headers): Promise<WebhookUpdate[]> {
  return createPrintoneWebhookHandler({ secret: process.env.PRINTONE_WEBHOOK_SECRET })(rawBody, headers);
}

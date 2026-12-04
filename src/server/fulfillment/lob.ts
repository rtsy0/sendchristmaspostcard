import sharp from "sharp";
import { LOB_ARTWORK_MAX_BYTES, type RecipientStatus } from "@/core/constants";
import type { Address } from "@/core/schemas";
import { AppError, type ProviderItemStatus } from "@/server/contracts";
import type { TrackedFulfilmentProvider } from "./submission";
import { encodeMultipart, prepareArtwork, providerError, providerReference, requestProvider, type MultipartField } from "./local-common";

const POSTCARDS = "https://api.lob.com/v1/postcards";
const POSTCARD_ID = /^psc_[a-z\d]+$/i;
const ADDRESS_ERRORS = new Set(["failed_deliverability_strictness", "address_length_exceeds_limit", "invalid_address"]);
// Lob's 4x6 template, measured from the top left of the 1875 × 1275 bleed canvas.
const INK_FREE = { left: 807, top: 487, width: 986, height: 714 };
const TRACKING: ReadonlyMap<string, RecipientStatus> = new Map([
  ["Mailed", "mailed"],
  ["In Transit", "mailed"],
  ["In Local Area", "mailed"],
  ["Processed for Delivery", "mailed"],
  ["Delivered", "mailed"],
  ["Re-Routed", "mailed"],
  ["Returned to Sender", "failed"],
]);

type LobPostcard = {
  id?: string;
  deleted?: boolean;
  status?: string;
  tracking_events?: Array<{ name?: string; type?: string }>;
  error?: { code?: string };
  metadata?: { ref?: string; index?: string };
};

function lobStatus(card: LobPostcard): { status: RecipientStatus; raw?: string } {
  if (card.deleted === true) return { status: "cancelled", raw: "deleted" };
  if (card.status === "failed") return { status: "failed", raw: "failed" };
  const events = Array.isArray(card.tracking_events) ? card.tracking_events : [];
  let mailed: string | undefined;
  for (const event of events) {
    const name = event?.name ?? event?.type;
    const state = name && TRACKING.get(name);
    if (state === "failed") return { status: state, raw: name };
    if (state === "mailed") mailed ??= name;
  }
  if (mailed) return { status: "mailed", raw: mailed };
  // Lob's rendered status only confirms that its PDF was generated.
  if (card.status === "rendered" || card.status === "processed") return { status: "submitted", raw: card.status };
  return { status: "submitted" };
}

function addressIssue(address: Address): { field: string; reason: string } | undefined {
  if (address.country !== "US") return { field: "country", reason: "Lob needs a US address." };
  if (!address.state || !/^[a-z]{2}$/i.test(address.state)) return { field: "state", reason: "Enter a two-letter US state code." };
  if (!/^\d{5}(?:-\d{4})?$/.test(address.postalCode)) return { field: "postalCode", reason: "Enter a five-digit US ZIP code or ZIP+4." };
  if (address.line1.length + (address.line2?.length ?? 0) > 50) {
    return { field: "line1", reason: "Use 50 characters or fewer across both street address lines for Lob." };
  }
}

function addressFields(address: Address): MultipartField[] {
  const splitAt = address.name.lastIndexOf(" ", 40);
  const split = splitAt > 0 && address.name.length - splitAt - 1 <= 40 ? splitAt : 40;
  const values = {
    name: address.name.slice(0, split).trimEnd(),
    company: address.name.slice(split).trimStart(),
    address_line1: address.line1,
    address_line2: address.line2,
    address_city: address.city,
    address_state: address.state?.toUpperCase(),
    address_zip: address.postalCode,
    address_country: address.country,
  };
  // A short name goes on one line even when it contains spaces.
  if (address.name.length <= 40) {
    values.name = address.name;
    values.company = "";
  }
  return Object.entries(values).flatMap(([name, value]) => value ? [{ name: `to[${name}]`, value }] : []);
}

function postcardUrl(id: string): string {
  if (!POSTCARD_ID.test(id)) throw providerError("lob", 400, "Invalid postcard ID.");
  return `${POSTCARDS}/${id}`;
}

async function prepareBack(png: Buffer): Promise<Buffer> {
  const back = await prepareArtwork(png, "lob_4x6", "back");
  const { left, top, width, height } = INK_FREE;
  return sharp(back).composite([{
    left, top, input: { create: { width, height, channels: 3, background: "#fff" } },
  }]).withDensity(300).png().toBuffer();
}

function limitArtworkSize(png: Buffer): Buffer | Promise<Buffer> {
  if (png.length <= LOB_ARTWORK_MAX_BYTES) return png;
  return sharp(png).withDensity(300).png({ palette: true }).toBuffer();
}

export function createLobProvider({ apiKey, readBlob, fetchImpl = fetch }: {
  apiKey: string;
  readBlob: (key: string) => Promise<Buffer>;
  fetchImpl?: typeof fetch;
}): TrackedFulfilmentProvider {
  async function request(url: string, init?: RequestInit) {
    const { response, data } = await requestProvider("lob", fetchImpl, apiKey, url, init);
    return { response, card: (data ?? {}) as LobPostcard };
  }

  return {
    name: "lob",
    tracksDispatch: true,
    async lookupSubmission({ mode, ref, index }) {
      if (!apiKey.startsWith(`${mode}_`)) return undefined;
      const metadata = { ref: providerReference(ref, "lob"), index: String(index) };
      const url = new URL(POSTCARDS);
      url.searchParams.set("metadata[ref]", metadata.ref);
      url.searchParams.set("metadata[index]", metadata.index);
      const { response, data } = await requestProvider("lob", fetchImpl, apiKey, url.href);
      const page = data as { data?: LobPostcard[]; next_url?: string | null } | null;
      if (!response.ok || !Array.isArray(page?.data)) throw providerError("lob", response.status, "Postcard lookup failed.");
      const card = page.data[0];
      if (!card && page.next_url === null) return null;
      if (page.data.length !== 1 || page.next_url || !card?.id || !POSTCARD_ID.test(card.id)
          || card.metadata?.ref !== metadata.ref || card.metadata.index !== metadata.index) return undefined;
      if (card.status === "failed" && !card.tracking_events?.length && !card.deleted) return null;
      return { recipientIndex: index, providerOrderId: card.id, ...lobStatus(card) };
    },
    async validateAddress(address) {
      const issue = addressIssue(address);
      return issue ? { valid: false, reason: issue.reason } : { valid: true };
    },
    async submit(order, beforeDispatch) {
      if (!apiKey.startsWith(`${order.mode}_`)) throw providerError("lob", 400, "The API key does not match the order mode.");
      if (order.format !== "a6" || order.printProfile !== "lob_4x6" || order.items.some(({ address }) => address.country !== "US")) {
        throw providerError("lob", 400, "Lob needs US recipients and the 4x6 print profile.");
      }
      for (const { address, recipientIndex } of order.items) {
        const issue = addressIssue(address);
        if (issue) throw new AppError("address_invalid", issue.reason, {
          status: 422, retryable: false, field: `recipients.${recipientIndex}.address.${issue.field}`,
        });
      }

      const items: ProviderItemStatus[] = [];
      for (const item of order.items) {
        const key = providerReference(order.ref, "lob", item.recipientIndex);
        const [front, back] = await Promise.all([
          readBlob(item.frontKey).then((png) => prepareArtwork(png, "lob_4x6", "front")).then(limitArtworkSize),
          readBlob(item.backKey).then(prepareBack).then(limitArtworkSize),
        ]);
        const { body, contentType } = encodeMultipart([
          { name: "size", value: "4x6" },
          { name: "use_type", value: "operational" },
          { name: "mail_type", value: "usps_first_class" },
          { name: "metadata[ref]", value: providerReference(order.ref, "lob") },
          { name: "metadata[index]", value: String(item.recipientIndex) },
          ...addressFields(item.address),
          { name: "front", value: front, filename: "front.png", contentType: "image/png" },
          { name: "back", value: back, filename: "back.png", contentType: "image/png" },
        ], key);
        await beforeDispatch?.(item.recipientIndex);
        const { response, card } = await request(POSTCARDS, {
          method: "POST",
          headers: { "content-type": contentType, "idempotency-key": key },
          body,
        });
        if (!response.ok) {
          if (response.status === 422 && ADDRESS_ERRORS.has(card.error?.code?.toLowerCase() ?? "")) {
            throw new AppError("address_invalid", "Lob could not verify the recipient address.", {
              status: 422, retryable: false, field: `recipients.${item.recipientIndex}.address`,
            });
          }
          throw providerError("lob", response.status, "Postcard submission failed.");
        }
        if (!card.id || !POSTCARD_ID.test(card.id)) throw providerError("lob", 502, "Postcard ID is missing or invalid.");
        items.push({ recipientIndex: item.recipientIndex, providerOrderId: card.id, ...lobStatus(card) });
      }
      return items;
    },
    async cancel(id) {
      const { response, card } = await request(postcardUrl(id), { method: "DELETE" });
      if (response.status === 422 && card.error?.code?.toLowerCase() === "not_deletable") return { cancelled: false };
      if (!response.ok) throw providerError("lob", response.status, "Postcard cancellation failed.");
      return { cancelled: card.deleted === true };
    },
    async status(id) {
      const { response, card } = await request(postcardUrl(id));
      if (!response.ok) throw providerError("lob", response.status, "Postcard status lookup failed.");
      return lobStatus(card);
    },
  };
}

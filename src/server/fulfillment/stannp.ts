import type { RecipientStatus } from "@/core/constants";
import type { Address } from "@/core/schemas";
import { AppError, type ProviderItemStatus } from "@/server/contracts";
import type { TrackedFulfilmentProvider } from "./submission";
import { encodeMultipart, prepareArtwork, providerError, providerReference, requestProvider, type MultipartField } from "./local-common";

const BASE = "https://api-eu1.stannp.com/v1";
const POSTCARDS = `${BASE}/postcards`;
const POSTCARD_ID = /^[1-9]\d*$/;
const TEST_ID = /^test-[a-f0-9]{64}$/;
const STATUSES: ReadonlyMap<string, RecipientStatus> = new Map([
  ["test", "submitted"],
  ["queued", "submitted"],
  ["processing", "submitted"],
  ["printing", "submitted"],
  ["printed", "printed"],
  ["dispatched", "mailed"],
  ["local_delivery", "mailed"],
  ["delivered", "mailed"],
  ["cancelled", "cancelled"],
  ["failed", "failed"],
  ["error", "failed"],
  ["returned", "failed"],
  ["undeliverable", "failed"],
  ["rejected", "rejected"],
]);

type Mailpiece = { id?: number | string; status?: string; dispatched?: string | null };
type ReportCard = Mailpiece & { type?: string; tags?: string };
type Report = { success?: boolean; data?: { success?: boolean; data?: { singles?: ReportCard[] } } };
type StannpResponse = { success?: boolean; data?: Mailpiece | number; error?: string | { code?: string; message?: string }; message?: string };

export function stannpStatus(mailpiece: Mailpiece): { status: RecipientStatus; raw?: string } {
  const raw = typeof mailpiece.status === "string" ? mailpiece.status.toLowerCase() : "";
  const state = STATUSES.get(raw);
  if (state === "failed" || state === "cancelled" || state === "rejected") return { status: state, raw };
  if (mailpiece.dispatched) return { status: "mailed", raw: "dispatched" };
  return state ? { status: state, raw } : { status: "submitted" };
}

function errorText({ error, message }: StannpResponse): string {
  return typeof error === "string" ? error : `${error?.code ?? ""} ${error?.message ?? message ?? ""}`;
}

function addressIssue(address: Address): { field: string; reason: string } | undefined {
  if (address.country !== "GB") return { field: "country", reason: "Stannp needs a UK address for this route." };
  if (!/^(?:GIR ?0AA|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/i.test(address.postalCode.trim())) {
    return { field: "postalCode", reason: "Enter a UK postcode." };
  }
}

function addressFields(address: Address): MultipartField[] {
  const names = address.name.trim().split(/\s+/);
  const values = {
    firstname: names.length > 1 ? names.slice(0, -1).join(" ") : undefined,
    lastname: names.at(-1),
    address1: address.line1,
    address2: address.line2,
    city: address.city,
    county: address.state,
    postcode: address.postalCode.trim().toUpperCase().replace(/\s*(\d[A-Z]{2})$/, " $1"),
    country: address.country,
  };
  return Object.entries(values).flatMap(([name, value]) => value ? [{ name: `recipient[${name}]`, value }] : []);
}

export function createStannpProvider({ apiKey, test, readBlob, firstClass = false, fetchImpl = fetch }: {
  apiKey: string;
  test: boolean;
  readBlob: (key: string) => Promise<Buffer>;
  firstClass?: boolean;
  fetchImpl?: typeof fetch;
}): TrackedFulfilmentProvider {
  async function request(path: string, init?: RequestInit) {
    const { response, data } = await requestProvider("stannp", fetchImpl, apiKey, `${POSTCARDS}/${path}`, init);
    return { response, payload: (data ?? {}) as StannpResponse };
  }

  return {
    name: "stannp",
    tracksDispatch: true,
    async lookupSubmission({ mode, ref, index, dispatchedAt }) {
      if (test !== (mode === "test")) return undefined;
      if (test) return null; // Sandbox creation cannot dispatch mail.
      const tag = providerReference(ref, "stannp", index);
      const start = dispatchedAt.toISOString().slice(0, 10);
      const end = new Date(dispatchedAt.getTime() + 24 * 60 * 60_000).toISOString().slice(0, 10);
      const { response, data } = await requestProvider("stannp", fetchImpl, apiKey, `${BASE}/reporting/list/${start}/${end}//${tag}`);
      const report = data as Report | null;
      const cards = report?.data?.data?.singles;
      if (!response.ok || !report?.success || !report.data?.success || !Array.isArray(cards)) {
        throw providerError("stannp", response.status, "Postcard lookup failed.");
      }
      if (!cards.length) return null;
      const card = cards[0];
      if (cards.length !== 1 || card.type !== "postcard" || !card.tags?.split(",").map((value) => value.trim()).includes(tag)
          || !POSTCARD_ID.test(String(card.id))) return undefined;
      return { recipientIndex: index, providerOrderId: String(card.id), ...stannpStatus(card) };
    },
    async validateAddress(address) {
      const issue = addressIssue(address);
      return issue ? { valid: false, reason: issue.reason } : { valid: true };
    },
    async submit(order, beforeDispatch) {
      if (test !== (order.mode === "test")) throw providerError("stannp", 400, "The provider mode does not match the order mode.");
      if (order.format !== "a6" || order.printProfile !== "stannp_a6" || order.items.some(({ address }) => address.country !== "GB")) {
        throw providerError("stannp", 400, "Stannp needs UK recipients and the A6 print profile.");
      }
      for (const { address, recipientIndex } of order.items) {
        const issue = addressIssue(address);
        if (issue) throw new AppError("address_invalid", issue.reason, {
          status: 422, retryable: false, field: `recipients.${recipientIndex}.address.${issue.field}`,
        });
      }

      const items: ProviderItemStatus[] = [];
      for (const item of order.items) {
        const key = providerReference(order.ref, "stannp", item.recipientIndex);
        const [front, back] = await Promise.all([
          readBlob(item.frontKey).then((png) => prepareArtwork(png, "stannp_a6", "front")),
          readBlob(item.backKey).then((png) => prepareArtwork(png, "stannp_a6", "back")),
        ]);
        const fields: MultipartField[] = [
          { name: "size", value: "A6" },
          { name: "padding", value: "0" },
          { name: "clearzone", value: "true" },
          { name: "post_unverified", value: "false" },
          ...addressFields(item.address),
          { name: "front", value: front, filename: "front.png", contentType: "image/png" },
          { name: "back", value: back, filename: "back.png", contentType: "image/png" },
        ];
        if (test) fields.push({ name: "test", value: "true" });
        else fields.push({ name: "tags", value: key });
        if (firstClass) fields.push({ name: "addons", value: "FIRST_CLASS" });
        const { body, contentType } = encodeMultipart(fields, key);
        await beforeDispatch?.(item.recipientIndex);
        const { response, payload } = await request("create", {
          method: "POST",
          headers: { "content-type": contentType, "x-idempotency-key": key },
          body,
        });
        if ((!response.ok && response.status !== 409) || payload.success !== true) {
          if (response.status < 500 && /(?:address|post\s?code).*(?:unverified|verif|invalid)|(?:unverified|invalid).*(?:address|post\s?code)/i.test(errorText(payload))) {
            throw new AppError("address_invalid", "Stannp could not verify the recipient address.", {
              status: 422, retryable: false, field: `recipients.${item.recipientIndex}.address`,
            });
          }
          throw providerError("stannp", response.ok ? 422 : response.status, "Postcard submission failed.");
        }
        const card = payload.data;
        if (!card || typeof card !== "object") throw providerError("stannp", 502, "Postcard data is missing.");
        // Stannp's sandbox does not create a mailpiece. Its response uses id 0 for each preview.
        const id = test && card.status === "test" ? `test-${key.slice(4)}` : String(card.id);
        if (test ? !TEST_ID.test(id) : !POSTCARD_ID.test(id)) throw providerError("stannp", 502, "Postcard ID is missing or invalid.");
        items.push({ recipientIndex: item.recipientIndex, providerOrderId: id, ...stannpStatus(card) });
      }
      return items;
    },
    async cancel(id) {
      if (test && TEST_ID.test(id)) return { cancelled: false };
      if (test || !POSTCARD_ID.test(id)) throw providerError("stannp", 400, "Invalid postcard ID for this mode.");
      const { response, payload } = await request("cancel", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ id }).toString(),
      });
      if ((response.ok || response.status === 422) && /(?:cannot be|can not be|already) cancel|already (?:processing|dispatched)/i.test(errorText(payload))) {
        return { cancelled: false };
      }
      if (!response.ok || payload.success !== true) throw providerError("stannp", response.ok ? 422 : response.status, "Postcard cancellation failed.");
      return { cancelled: payload.data === 1 };
    },
    async status(id) {
      if (test && TEST_ID.test(id)) return { status: "submitted", raw: "test" };
      if (test || !POSTCARD_ID.test(id)) throw providerError("stannp", 400, "Invalid postcard ID for this mode.");
      const { response, payload } = await request(`get/${id}`);
      if (!response.ok || payload.success !== true) throw providerError("stannp", response.ok ? 422 : response.status, "Postcard status lookup failed.");
      if (!payload.data || typeof payload.data !== "object") throw providerError("stannp", 502, "Postcard data is missing.");
      return stannpStatus(payload.data);
    },
  };
}

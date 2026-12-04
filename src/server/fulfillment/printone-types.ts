/**
 * Hand-written subset of the print.one v3 API types we use.
 * Source: https://api.print.one/docs/v3/swagger.json (fetched 2026-12-04), checked against read-only
 * GET responses from the live account. The v2 API is closed to our account ("Legacy API access not allowed").
 */

export type PrintOneFormat =
  | "POSTCARD_A5"
  | "POSTCARD_A6"
  | "POSTCARD_SQ15"
  | "POSTCARD_MAXI"
  | "POSTCARD_DIN_LONG"
  | "GREETINGCARD_SQ14"
  | "LETTER_A4"
  | "SELFMAILER_MAXI";

export type PrintOneFinish = "GLOSSY" | "MATTE";

/** print.one routes every item to one of these campaign destinations by recipient country. */
export type PrintOneDestination = "NETHERLANDS" | "GERMANY" | "INTERNATIONAL";

/**
 * `status` of an item. The v3 spec only names order_created, order_cancelled and order_failed; the
 * rest come from @print-one/print-one-js (lib/enums/Status.js). Treat unknown values as in progress.
 */
export type PrintOneItemStatus =
  | "order_created"
  | "order_pdf_queued"
  | "order_pdf_created"
  | "order_scheduled"
  | "order_pdf_delivered"
  | "order_cancelled"
  | "order_failed";

export type PrintOneFriendlyStatus = "Processing" | "Success" | "Scheduled" | "Sent" | "Cancelled" | "Failed";

/** AddressDto. `country` accepts ISO 3166-1 alpha-2. There is no state/province field. */
export interface PrintOneAddress {
  name: string;
  address: string;
  addressLine2?: string;
  postalCode: string;
  city: string;
  country: string;
}

export type PrintOneMergeVariables = Record<string, string | number | boolean>;

/** POST /v3/campaigns/{campaignId}/items body (AddCampaignItemRequestDto). There is no per-item reference field. */
export interface PrintOneAddItemRequest {
  recipient: PrintOneAddress;
  mergeVariables?: PrintOneMergeVariables;
  /** A draft is never delivered until POST …/items/{itemId}/send. */
  draft?: boolean;
  /** Continuous campaigns only. Left out, the item goes with the destination's next send date. */
  sendDate?: string;
}

/** AddCampaignItemResponseDto: item create/get/list/cancel/send, and the order_status_update webhook `data`. */
export interface PrintOneItem {
  id: string;
  campaignId?: string;
  companyId?: string;
  templateId?: string;
  templateVersion?: number;
  finish?: PrintOneFinish;
  format?: PrintOneFormat | null;
  mergeVariables?: Record<string, unknown>;
  recipient?: Partial<PrintOneAddress>;
  definitiveCountryId?: string;
  destination?: PrintOneDestination;
  /** Campaign-level billing id (shows on the invoice), not per item. */
  billingId?: string | null;
  status: PrintOneItemStatus | (string & {});
  friendlyStatus?: PrintOneFriendlyStatus | (string & {});
  draft?: boolean;
  errors?: Array<{ code?: number; message?: string }>;
  warnings?: string[];
  sendDate?: string;
  createdAt?: string;
  updatedAt?: string;
  anonymizedAt?: string | null;
}

/** `{ data }` envelope used by single-resource v3 responses. */
export interface PrintOneEnvelope<T> {
  data: T;
}

/** nestjs-paginate list shape used by v3 list endpoints. */
export interface PrintOnePage<T> {
  data: T[];
  meta?: { itemsPerPage?: number; totalItems?: number; currentPage?: number; totalPages?: number };
  links?: Record<string, string | null>;
}

/** POST /v3/custom-files `data` (CustomFileGenericResponseDto). */
export interface PrintOneCustomFile {
  id: string;
  fileName: string;
  fileExtension?: string;
  size?: number;
  metadata?: Record<string, unknown>;
  companyId?: string;
  createdAt?: string;
}

/** GET /v3/campaigns/{campaignId} `data` (GetCampaignResponseDto, abridged). */
export interface PrintOneCampaign {
  id: string;
  name: string;
  scheduleType: "continuous" | "one-off";
  status: "created" | "running" | "paused" | "completed" | "archived" | (string & {});
  mergeVariables: string[];
  destinations: Array<{
    destination: PrintOneDestination | PrintOneDestination[];
    product: PrintOneFormat;
    finish: PrintOneFinish;
    threshold: number;
    designId?: string;
    enabled?: boolean;
    nextSendDate?: string;
  }>;
}

/** POST /v3/address/validate */
export interface PrintOneValidateAddressRequest {
  country: string;
  postalCode: string;
  address: string;
  city: string;
}
export interface PrintOneValidateAddressResponse {
  data: {
    valid: boolean;
    address: (Omit<PrintOneAddress, "name"> & { destination: PrintOneDestination }) | null;
    error: { message?: string } | string | null;
  };
}

/**
 * Error bodies. v3: `{ status, message, code: "100xx", uri, errors?: [{ code, message }] }`.
 * Some v3 routes still answer in the older `{ statusCode, message: string[] }` shape.
 */
export interface PrintOneErrorBody {
  statusCode?: number;
  status?: number;
  message?: string | string[];
  code?: string | number;
  uri?: string;
  errors?: Array<{ code?: string | number; message?: string }>;
}

/** Webhook body. Header `x-webhook-hmac-sha256` = base64(HMAC-SHA256(rawBody, webhookSecret)). */
export interface PrintOneWebhookPayload {
  event: "order_status_update" | "template_preview_rendered" | "coupon_code_used" | "qr_code_scanned" | "mailing_sent" | (string & {});
  data: (PrintOneItem & { isBillable?: boolean }) | Record<string, unknown>;
  created_at?: string;
}

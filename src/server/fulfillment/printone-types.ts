/**
 * Hand-written subset of the print.one API types we use.
 * Source: https://api.print.one/docs/v2/swagger.json and /docs/v3/swagger.json (fetched 2026-12-03),
 * plus the order status enum from @print-one/print-one-js 1.5.0 (lib/enums/Status.js).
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

/** `status` of an order. print.one may add values; treat unknown ones as in-progress. */
export type PrintOneOrderStatus =
  | "order_created"
  | "order_pdf_queued"
  | "order_pdf_created"
  | "order_scheduled"
  | "order_pdf_delivered"
  | "order_cancelled"
  | "order_failed";

export type PrintOneFriendlyStatus = "Processing" | "Success" | "Scheduled" | "Sent" | "Cancelled" | "Failed";

/** AddressDto (v2 + v3). `country` accepts ISO 3166-1 alpha-2. There is no state/province field. */
export interface PrintOneAddress {
  name: string;
  address: string;
  addressLine2?: string;
  postalCode: string;
  city: string;
  country: string;
}

/** POST /v2/orders body (CreateOrderRequest). */
export interface PrintOneCreateOrderRequest {
  recipient: PrintOneAddress;
  sender?: PrintOneAddress;
  templateId: string;
  finish: PrintOneFinish;
  mergeVariables: Record<string, string>;
  billingId?: string;
  sendDate?: string;
  stampId?: string;
}

/** CreateOrderResponse (also returned by GET /v2/orders/{id}, cancel, list, and order_status_update webhooks). */
export interface PrintOneOrder {
  id: string;
  companyId?: string;
  templateId?: string;
  templateVersion?: number;
  finish?: PrintOneFinish;
  format?: PrintOneFormat | null;
  mergeVariables?: Record<string, unknown>;
  recipient?: Partial<PrintOneAddress>;
  definitiveCountryId?: string;
  region?: string;
  deliverySpeed?: "FAST" | "SLOW";
  billingId?: string;
  isBillable?: boolean;
  status: PrintOneOrderStatus | (string & {});
  friendlyStatus?: PrintOneFriendlyStatus | (string & {});
  errors?: string[];
  warnings?: string[];
  sendDate?: string;
  createdAt?: string;
  updatedAt?: string;
  anonymizedAt?: string | null;
}

export interface PrintOnePaginated<T> {
  data: T[];
  total?: number;
  page?: number;
  pageSize?: number;
  pages?: number;
}

/** POST /v2/templates body (CreateTemplateV2RequestDto). Pages are HTML with Handlebars-style merge variables. */
export interface PrintOneCreateTemplateRequest {
  name: string;
  format: PrintOneFormat;
  labels: string[];
  pages: Array<{ content: string }>;
}

export interface PrintOneTemplate {
  id: string;
  name: string;
  format: PrintOneFormat;
  mergeVariables?: string[];
  version?: number;
}

/** POST /v2/customfiles response (CustomFileGenericResponseDto). */
export interface PrintOneCustomFile {
  id: string;
  fileName: string;
  fileExtension: string;
  size: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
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
    address: (Omit<PrintOneAddress, "name"> & { destination: "NETHERLANDS" | "GERMANY" | "INTERNATIONAL" }) | null;
    error: { message?: string } | string | null;
  };
}

/** v2 error body: `{ statusCode, message: string[] }`. v3 error body: `{ status, message, code: "100xx", uri }`. */
export interface PrintOneErrorBody {
  statusCode?: number;
  status?: number;
  message?: string | string[];
  code?: string | number;
  uri?: string;
}

/** Webhook body. Header `x-webhook-hmac-sha256` = base64(HMAC-SHA256(rawBody, webhookSecret)). */
export interface PrintOneWebhookPayload {
  event: "order_status_update" | "template_preview_rendered" | "batch_status_update" | "coupon_code_used" | "qr_code_scanned" | (string & {});
  data: PrintOneOrder | Record<string, unknown>;
  created_at?: string;
}

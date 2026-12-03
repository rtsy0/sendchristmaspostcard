/**
 * Internal service contracts. Every server module implements or consumes these exact shapes.
 * Owned by the coordinator — change only with a ledger ruling.
 */
import type {
  PrintProfile,
  ProviderName,
  Currency,
  FontId,
  Format,
  Lang,
  Mode,
  OrderStatus,
  Orientation,
  PhotoFit,
  RecipientStatus,
  Zone,
} from "@/core/constants";
import type { Address, Card, ErrorCode } from "@/core/schemas";

/* ---------------------------------------------------------------- errors */

/** Thrown anywhere; mapped to problem+json (REST) and structured tool errors (MCP/WebMCP). */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly opts: { status?: number; field?: string; hint?: string; retryable?: boolean; details?: unknown } = {},
  ) {
    super(message);
    this.name = "AppError";
  }
}

/* ---------------------------------------------------------------- render (src/server/render) */

export type ResolvedFront =
  | { type: "design"; designId: string; greetingLang?: Lang }
  | { type: "photo"; image: Buffer; fit: PhotoFit; frameDesignId?: string; greetingLang?: Lang };

export interface RenderSpec {
  format: Format;
  orientation: Orientation;
  front: ResolvedFront;
  message: string;
  from?: string;
  font: FontId;
  /** Shown on preview backs only. Print backs leave the address/franking zone empty for the printer. */
  recipient?: Address;
  purpose: "preview" | "print";
  /** "TEST" watermark on test-mode previews. */
  watermark?: "TEST";
  /** Print geometry for purpose=print (provider product). Defaults from format: printone_a6 / printone_square. */
  printProfile?: PrintProfile;
}

export interface Renderer {
  /** PNG at print resolution for purpose=print, ~1200px long edge for preview. */
  renderFront(spec: RenderSpec): Promise<Buffer>;
  renderBack(spec: RenderSpec): Promise<Buffer>;
  /** Deterministic layout check; used by prepare before any rendering. */
  measureMessage(input: { message: string; from?: string; font: FontId; format: Format; orientation: Orientation }): {
    fits: boolean;
    lines: number;
    maxLines: number;
    unsupportedChars: string[];
  };
}

/* ---------------------------------------------------------------- storage (src/server/storage) */

export interface BlobStore {
  /** Private blob (uploads, print files, back previews). Returns an internal key, not a public URL. */
  putPrivate(key: string, data: Buffer, contentType: string): Promise<{ key: string }>;
  getPrivate(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  deletePrivate(keys: string[]): Promise<void>;
}

/* ---------------------------------------------------------------- uploads (src/server/uploads) */

export interface StoredUpload {
  id: string;
  mode: Mode;
  blobKey: string;
  width: number;
  height: number;
  sha256: string;
  createdAt: Date;
  expiresAt: Date;
}

/* ---------------------------------------------------------------- moderation (src/server/moderation) */

export type ModerationVerdict = { decision: "allow" } | { decision: "review"; reasons: string[] } | { decision: "reject"; reasons: string[] };

export interface Moderator {
  /** Text: message, from line, recipient names. */
  checkText(texts: string[]): Promise<ModerationVerdict>;
  /** Image bytes. Implementations without image capability MUST return {decision:"review", reasons:["image_moderation_unavailable"]}. */
  checkImage(image: Buffer): Promise<ModerationVerdict>;
}

/* ---------------------------------------------------------------- fulfilment (src/server/fulfillment) */

export interface FulfilmentItem {
  recipientIndex: number;
  address: Address;
  /** Private blob keys of print-resolution PNGs. Provider adapters upload/attach as their API requires. */
  frontKey: string;
  backKey: string;
}

export interface FulfilmentOrder {
  ref: string;
  mode: Mode;
  format: Format;
  orientation: Orientation;
  /** Artwork geometry the item PNGs were rendered at (must match the provider). */
  printProfile: PrintProfile;
  items: FulfilmentItem[];
}

export type ProviderItemStatus = { recipientIndex: number; providerOrderId: string; status: RecipientStatus; raw?: string };

export interface FulfilmentProvider {
  /** "mock" stands in for any provider in test mode when that provider has no test key. */
  readonly name: ProviderName | "mock";
  /** Idempotent on (ref, recipientIndex): re-submitting returns existing provider ids. */
  submit(order: FulfilmentOrder): Promise<ProviderItemStatus[]>;
  cancel(providerOrderId: string): Promise<{ cancelled: boolean }>;
  status(providerOrderId: string): Promise<{ status: RecipientStatus; raw?: string }>;
  validateAddress?(address: Address): Promise<{ valid: boolean; reason?: string }>;
}

/* ---------------------------------------------------------------- security (src/server/security) */

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

export type RateLimitBucket = "quote" | "upload" | "prepare" | "checkout" | "status" | "mcp" | "pay";

/* ---------------------------------------------------------------- orders (src/server/orders) */

export interface RequestContext {
  ip: string;
  userAgent?: string;
  idempotencyKey?: string;
  surface: "web" | "rest" | "mcp" | "webmcp";
}

export interface StoredRecipient {
  index: number;
  address: Address;
  message: string;
  country: string;
  zone: Zone;
  unitAmount: number;
  status: RecipientStatus;
  /** Routed fulfilment provider (set at prepare time via routeFor). */
  provider: ProviderName | "mock" | null;
  printProfile: PrintProfile | null;
  providerOrderId: string | null;
  backPreviewKey: string | null;
  backPrintKey: string | null;
}

export interface StoredOrder {
  id: string;
  ref: string;
  mode: Mode;
  status: OrderStatus;
  currency: Currency;
  totalAmount: number;
  card: Card;
  buyerEmail: string | null;
  payloadHash: string;
  frontPreviewKey: string | null;
  frontPrintKey: string | null;
  stripeCheckoutSessionId: string | null;
  stripeCheckoutUrl: string | null;
  stripeCheckoutExpiresAt: Date | null;
  stripePaymentIntentId: string | null;
  moderation: ModerationVerdict | null;
  createdAt: Date;
  updatedAt: Date;
  paidAt: Date | null;
  submittedAt: Date | null;
  expiresAt: Date;
  recipients: StoredRecipient[];
}

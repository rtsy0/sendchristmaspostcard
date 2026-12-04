/**
 * Public input/output schemas shared by web, REST, MCP and WebMCP.
 * The OpenAPI document and MCP tool schemas are generated from these (z.toJSONSchema).
 * Changing a field here changes every surface — keep descriptions agent-friendly.
 */
import { z } from "zod";
import {
  CURRENCIES,
  FONT_IDS,
  FORMATS,
  LANGS,
  LIMITS,
  MODES,
  ORDER_STATUSES,
  ORIENTATIONS,
  PHOTO_FITS,
  RECIPIENT_STATUSES,
  ZONES,
  type RetiredFormat,
} from "./constants";
import { CURRENCY_RULE } from "./currency";

export const ModeSchema = z
  .enum(MODES)
  .describe('Use "live" on sendchristmaspostcard.com. "test" works only on development and preview deployments.');
export const CurrencySchema = z
  .enum(CURRENCIES)
  .describe("ISO 4217 code. An order's currency follows its destinations: USD if every card goes to the US, GBP if every card goes to the UK, otherwise EUR. Stripe Checkout may also offer the payer the total in their own currency.");
/** Deprecated request field: still accepted so older clients keep working, and ignored. */
const IgnoredCurrencyInput = z.string().optional().meta({ deprecated: true, description: `Ignored. ${CURRENCY_RULE}` });
/** Shown when a client asks for a format we do not sell (e.g. the retired "square"). */
export const FORMAT_ONLY_A6 = "Only A6 (148×105 mm) postcards are offered.";
export const FormatSchema = z
  .enum(FORMATS, { error: FORMAT_ONLY_A6 })
  .describe('Card size. Only "a6" = classic 148×105 mm postcard (the default; omit it). Use orientation for landscape or portrait.');
export const OrientationSchema = z.enum(ORIENTATIONS).describe("Front orientation. Default landscape.");
export const FontIdSchema = z.enum(FONT_IDS).describe("Font for the message on the back.");
export const LangSchema = z.enum(LANGS).describe("Language of the printed greeting on designs that have one.");
export const CountrySchema = z
  .string()
  .length(2)
  .transform((s) => s.toUpperCase())
  .describe("ISO 3166-1 alpha-2 country code of the recipient, e.g. DE, US, CH.");

export const AddressSchema = z
  .object({
    name: z.string().min(1).max(80).describe("Recipient full name as it should appear on the card."),
    line1: z.string().min(1).max(100).describe("Street and house number."),
    line2: z.string().max(100).optional().describe("Apartment, floor, c/o, etc."),
    postalCode: z.string().max(20).default("").describe("Postal / ZIP code. Required where the country uses one."),
    city: z.string().min(1).max(60),
    state: z.string().max(60).optional().describe("State/province/region. Required for US, CA, AU."),
    country: CountrySchema,
  })
  .describe("Recipient postal address. Never guess fields — ask the user.");
export type Address = z.infer<typeof AddressSchema>;

export const RecipientSchema = z.object({
  address: AddressSchema,
  message: z
    .string()
    .max(LIMITS.maxMessageChars)
    .optional()
    .describe("Optional per-recipient message overriding the card message."),
});
export type Recipient = z.infer<typeof RecipientSchema>;

export const DesignFrontSchema = z.object({
  type: z.literal("design"),
  designId: z.string().min(1).max(64).describe("Id from list_designs / GET /api/v1/designs."),
  greetingLang: LangSchema.optional(),
});
export const PhotoFrontSchema = z.object({
  type: z.literal("photo"),
  uploadId: z.string().min(1).max(64).describe("Id returned by upload_photo / POST /api/v1/uploads."),
  fit: z
    .enum(PHOTO_FITS)
    .default("cover")
    .describe('"cover" (default) = plain photo with no frame, filling the card edge to edge and centre-cropped to its shape (an image of 1819 × 1311 px landscape or 1311 × 1819 px portrait fits exactly). "full" = the whole photo, uncropped, centred on a blurred copy of itself. "frame" = the whole photo inside a festive frame (see frameDesignId).'),
  frameDesignId: z.string().max(64).optional().describe('Only for fit="frame": a design id of kind "frame" from list_designs. Defaults to frame-evergreen. Ignored by "cover" and "full".'),
  greetingLang: LangSchema.optional().describe('Optional greeting caption; omit it for no caption (the default). Prints the greeting in this language inside the frame for fit="frame", or as white text on a dark band along the bottom of the photo for "cover" and "full".'),
});
export const FrontSchema = z.discriminatedUnion("type", [DesignFrontSchema, PhotoFrontSchema]);
export type Front = z.infer<typeof FrontSchema>;

export const CardSchema = z.object({
  format: FormatSchema.default("a6"),
  orientation: OrientationSchema.default("landscape"),
  front: FrontSchema,
  message: z
    .string()
    .min(1)
    .max(LIMITS.maxMessageChars)
    .describe(`Message printed on the back (max ${LIMITS.maxMessageChars} chars; must also fit the layout — prepare returns message_too_long otherwise).`),
  from: z.string().max(LIMITS.maxFromChars).optional().describe("Optional sign-off line, e.g. 'Love, Anna & Tom'."),
  font: FontIdSchema.default("handwritten"),
});
export type Card = z.infer<typeof CardSchema>;
/** A card as read back from an order row. Rows written before A6-only may still hold a retired format. */
export type StoredCard = Omit<Card, "format"> & { format: Card["format"] | RetiredFormat };
export function hasOfferedFormat(card: StoredCard): card is Card {
  return (FORMATS as readonly string[]).includes(card.format);
}

export const QuoteInputSchema = z.object({
  countries: z.array(CountrySchema).min(1).max(LIMITS.maxRecipients).describe(`One entry per card (recipient country). ${CURRENCY_RULE}`),
  currency: IgnoredCurrencyInput,
  format: FormatSchema.optional().describe("Card format for the delivery estimate. Defaults to a6."),
  mode: ModeSchema.optional().describe("Mode for the delivery estimate. Defaults to live routing (US printed by Lob, GB by Stannp, everywhere else by print.one)."),
});
export type QuoteInput = z.infer<typeof QuoteInputSchema>;

export const PrepareInputSchema = z.object({
  mode: ModeSchema,
  card: CardSchema,
  recipients: z.array(RecipientSchema).min(1).max(LIMITS.maxRecipients).describe(`One card per recipient. ${CURRENCY_RULE}`),
  currency: IgnoredCurrencyInput,
  buyerEmail: z.string().email().max(254).optional().describe("Optional. The Stripe checkout page asks the payer for an email for the receipt; this fills it in."),
  locale: z.string().max(16).optional(),
});
export type PrepareInput = z.infer<typeof PrepareInputSchema>;

export const MoneySchema = z.object({
  amount: z.number().int().describe("Minor units (cents)."),
  currency: CurrencySchema,
  formatted: z.string().describe("Human-readable, e.g. €3.25"),
});
export type Money = z.infer<typeof MoneySchema>;

export const QuoteLineSchema = z.object({
  country: z.string(),
  zone: z.enum(ZONES),
  unitPrice: MoneySchema,
  orderBy: z.string().describe("ISO datetime: order before this for likely delivery before Christmas."),
  // Two-item array, not z.tuple: tuple JSON Schema (prefixItems + items:false) fails draft-07 validators such as the MCP SDK's.
  estimatedDeliveryDays: z.array(z.number().int()).length(2).describe("[min, max] business days after the print run."),
  likelyArrivesBeforeChristmas: z.boolean(),
});
export const QuoteSchema = z.object({
  lines: z.array(QuoteLineSchema),
  total: MoneySchema,
  taxIncluded: z.literal(true),
  nextPrintRun: z.string().describe("ISO datetime of the print run that covers every card in the quote. Each destination's supplier has its own run: print.one 06:00 Europe/Amsterdam, Lob 10:00 America/Los_Angeles, Stannp the next UK working day. Weekends and supplier holidays are skipped."),
  notes: z.array(z.string()),
});
export type Quote = z.infer<typeof QuoteSchema>;

export const OrderStatusSchema = z.enum(ORDER_STATUSES);
export const RecipientStatusSchema = z.enum(RECIPIENT_STATUSES);

/** Minimal-PII public view of an order. NEVER add names, addresses or message text here. */
export const OrderViewSchema = z.object({
  ref: z.string().describe("Private order reference. Treat like a password."),
  mode: ModeSchema,
  status: OrderStatusSchema,
  createdAt: z.string(),
  total: MoneySchema,
  cards: z.number().int(),
  recipients: z.array(z.object({
    index: z.number().int(),
    country: z.string(),
    status: RecipientStatusSchema,
    refundStatus: z.enum(["pending", "refunded"]).optional().describe("Refund outcome for a cancelled or rejected card, when known."),
  })),
  statusUrl: z.string().url(),
  checkoutUrl: z.string().url().nullable().describe("Stripe-hosted payment page (when awaiting payment)."),
  frontPreviewUrl: z.string().url().nullable(),
  nextActions: z.array(z.string()).describe("What the agent can do next, in order of preference."),
});
export type OrderView = z.infer<typeof OrderViewSchema>;

export const PreparedOrderSchema = z.object({
  order: OrderViewSchema,
  quote: QuoteSchema,
  previews: z.object({
    front: z.string().url(),
    backs: z.array(z.string().url()).describe("One back preview per recipient (shows message + address)."),
  }),
  payment: z.object({
    checkoutUrl: z.string().url().describe("Give this to the human to pay (card, Apple/Google Pay, BLIK, Link, Revolut, Klarna)."),
    expiresAt: z.string(),
    mpp: z
      .object({ endpoint: z.string().url(), amount: z.number().int(), currency: CurrencySchema })
      .nullable()
      .describe("Machine Payments Protocol endpoint for agents that can pay (HTTP 402). Null when unavailable."),
  }),
  payloadHash: z.string().describe("sha256 of the canonical order payload; binds price and content."),
  warnings: z.array(z.string()),
});
export type PreparedOrder = z.infer<typeof PreparedOrderSchema>;

export const UploadInputSchema = z.object({
  mode: ModeSchema,
  source: z.discriminatedUnion("type", [
    z.object({ type: z.literal("url"), url: z.string().url().max(2048).describe("Public https URL of a JPEG/PNG/WebP/HEIC image.") }),
    z.object({
      type: z.literal("base64"),
      data: z.string().max(21_000_000).describe("Base64 image bytes (no data: prefix), max 15 MB decoded."),
      filename: z.string().max(120).optional(),
    }),
  ]),
});
export type UploadInput = z.infer<typeof UploadInputSchema>;

export const UploadResultSchema = z.object({
  uploadId: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  previewUrl: z.string().url(),
  expiresAt: z.string(),
  warnings: z.array(z.string()),
});
export type UploadResult = z.infer<typeof UploadResultSchema>;

export const DesignSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  hasGreeting: z.boolean(),
  kind: z.enum(["design", "frame"]).describe('"frame" designs are used with photo fronts (fit="frame").'),
  thumbnailUrl: z.string().url(),
});
export type DesignSummary = z.infer<typeof DesignSummarySchema>;
export const DesignsResultSchema = z.object({ designs: z.array(DesignSummarySchema) });
export const CheckoutLinkSchema = z.object({ checkoutUrl: z.string().url(), expiresAt: z.string().datetime() });

/** Error codes shared by every surface (REST problem+json `code`, MCP structured error `code`). */
export const ERROR_CODES = [
  "validation_failed",
  "unknown_design",
  "unknown_upload",
  "upload_too_large",
  "upload_unsupported_type",
  "upload_fetch_failed",
  "message_too_long",
  "country_not_supported",
  "address_invalid",
  "content_rejected",
  "order_not_found",
  "order_not_payable",
  "order_not_cancellable",
  "amount_exceeds_max",
  "confirmation_required",
  "live_mode_unavailable",
  "mpp_unavailable",
  "payment_required",
  "payment_pending",
  "idempotency_conflict",
  "rate_limited",
  "payment_provider_error",
  "fulfilment_error",
  "internal_error",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

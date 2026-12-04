/**
 * Postgres schema (Neon, drizzle). Column names are snake_case; TS properties mirror
 * `StoredOrder` / `StoredRecipient` / `StoredUpload` in src/server/contracts.ts.
 *
 * Migrations: `npm run db:generate` (drizzle-kit) → `drizzle/*.sql`; apply with `npm run db:migrate`.
 */
import {
  bigserial,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Currency, Mode, OrderStatus, PrintProfile, RecipientStatus, Zone } from "@/core/constants";
import type { Address, Quote, StoredCard } from "@/core/schemas";
import type { ModerationVerdict, StoredRecipient } from "@/server/contracts";

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/* ------------------------------------------------------------------ orders */

export type OrderSweepClass = "dispatch" | "refund" | "tracking";
export type PaymentMethod = "checkout" | "mpp";

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public 128-bit random reference. Treat like a password. */
    ref: text("ref").notNull(),
    mode: text("mode").$type<Mode>().notNull(),
    status: text("status").$type<OrderStatus>().notNull(),
    currency: text("currency").$type<Currency>().notNull(),
    totalAmount: integer("total_amount").notNull(),
    /** Loosely typed: rows from before A6-only may hold format "square" (see RETIRED_FORMATS). */
    card: jsonb("card").$type<StoredCard>().notNull(),
    buyerEmail: text("buyer_email"),
    payloadHash: text("payload_hash").notNull(),
    frontPreviewKey: text("front_preview_key"),
    frontPrintKey: text("front_print_key"),
    quote: jsonb("quote").$type<Quote>(),
    prepareWarnings: jsonb("prepare_warnings").$type<string[]>().notNull().default([]),
    photoKey: text("photo_key"),
    profileFrontKeys: jsonb("profile_front_keys").$type<Partial<Record<PrintProfile, string>>>().notNull().default({}),
    stripeCheckoutSessionId: text("stripe_checkout_session_id"),
    stripeCheckoutUrl: text("stripe_checkout_url"),
    stripeCheckoutExpiresAt: tstz("stripe_checkout_expires_at"),
    checkoutAttemptedAt: tstz("checkout_attempted_at"),
    checkoutReconciledAt: tstz("checkout_reconciled_at"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    /** How the recorded PaymentIntent was paid: Stripe Checkout or a Machine Payments Protocol charge. */
    paymentMethod: text("payment_method").$type<PaymentMethod>(),
    /** Set before an MPP charge reaches Stripe and cleared once its outcome is known, so a lost result is reconciled. */
    mppAttemptedAt: tstz("mpp_attempted_at"),
    stripeChargeRefunds: jsonb("stripe_charge_refunds").$type<Record<string, { amount: number; full: boolean }>>().notNull().default({}),
    stripeRefundRequestedIntentId: text("stripe_refund_requested_intent_id"),
    stripeRefundDisposition: text("stripe_refund_disposition").$type<"cancelled" | "rejected">(),
    moderation: jsonb("moderation").$type<ModerationVerdict>(),
    idempotencyKey: text("idempotency_key"),
    ipHash: text("ip_hash"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
    paidAt: tstz("paid_at"),
    reviewApprovedAt: tstz("review_approved_at"),
    submittedAt: tstz("submitted_at"),
    operationId: uuid("operation_id"),
    operationUntil: tstz("operation_until"),
    piiPurgedAt: tstz("pii_purged_at"),
    terminalAt: tstz("terminal_at"),
    sweepCheckedAt: jsonb("sweep_checked_at").$type<Partial<Record<OrderSweepClass, string>>>().notNull().default({}),
    expiresAt: tstz("expires_at").notNull(),
  },
  (t) => [
    uniqueIndex("orders_ref_uq").on(t.ref),
    uniqueIndex("orders_stripe_session_uq").on(t.stripeCheckoutSessionId),
    index("orders_idempotency_key_idx").on(t.idempotencyKey),
    index("orders_front_preview_key_idx").on(t.frontPreviewKey),
    index("orders_ip_hash_idx").on(t.ipHash, t.createdAt),
    index("orders_status_idx").on(t.status, t.expiresAt),
  ],
);

/* ------------------------------------------------------------------ recipients */

export const recipients = pgTable(
  "recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** 0-based position within the order (StoredRecipient.index). */
    index: integer("index").notNull(),
    /** Nulled/redacted after the PII retention window. */
    address: jsonb("address").$type<Address>().notNull(),
    message: text("message").notNull(),
    country: text("country").notNull(),
    zone: text("zone").$type<Zone>().notNull(),
    unitAmount: integer("unit_amount").notNull(),
    status: text("status").$type<RecipientStatus>().notNull(),
    /** Fulfilment provider routed to: "printone" | "lob" | "stannp" | "mock". */
    provider: text("provider").$type<NonNullable<StoredRecipient["provider"]>>(),
    printProfile: text("print_profile").$type<NonNullable<StoredRecipient["printProfile"]>>(),
    providerOrderId: text("provider_order_id"),
    backPreviewKey: text("back_preview_key"),
    backPrintKey: text("back_print_key"),
    submitStartedAt: tstz("submit_started_at"),
    submitAttempts: integer("submit_attempts").notNull().default(0),
    submitRetryAt: tstz("submit_retry_at"),
    submitDispatchedAt: tstz("submit_dispatched_at"),
    cancelRequestedAt: tstz("cancel_requested_at"),
    refundRequestedAt: tstz("refund_requested_at"),
    refundRequestedStatus: text("refund_requested_status").$type<"cancelled" | "rejected">(),
    refundedAt: tstz("refunded_at"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("recipients_order_id_idx").on(t.orderId),
    uniqueIndex("recipients_order_index_uq").on(t.orderId, t.index),
    index("recipients_provider_order_id_idx").on(t.providerOrderId),
    index("recipients_back_preview_key_idx").on(t.backPreviewKey),
  ],
);

/* ------------------------------------------------------------------ uploads */

export const uploads = pgTable(
  "uploads",
  {
    /** "up_" + 32 hex chars (128-bit random). */
    id: text("id").primaryKey(),
    mode: text("mode").$type<Mode>().notNull(),
    blobKey: text("blob_key").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sha256: text("sha256").notNull(),
    ipHash: text("ip_hash"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    expiresAt: tstz("expires_at").notNull(),
  },
  (t) => [index("uploads_expires_at_idx").on(t.expiresAt)],
);

/* ------------------------------------------------------------------ order events (audit log) */

export const orderEvents = pgTable(
  "order_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>(),
    at: tstz("at").notNull().defaultNow(),
  },
  (t) => [index("order_events_order_id_idx").on(t.orderId, t.at)],
);

/* ------------------------------------------------------------------ idempotency */

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    key: text("key").notNull(),
    scope: text("scope").notNull(),
    requestHash: text("request_hash").notNull(),
    /** Null while the first request is still in flight. */
    response: jsonb("response"),
    statusCode: integer("status_code"),
    createdAt: tstz("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.scope, t.key] }), index("idempotency_keys_created_at_idx").on(t.createdAt)],
);

/* ------------------------------------------------------------------ rate limits */

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: tstz("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index("rate_limits_window_start_idx").on(t.windowStart)],
);

export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;
export type RecipientRow = typeof recipients.$inferSelect;
export type NewRecipientRow = typeof recipients.$inferInsert;
export type UploadRow = typeof uploads.$inferSelect;
export type OrderEventRow = typeof orderEvents.$inferSelect;

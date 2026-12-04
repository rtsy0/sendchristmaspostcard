ALTER TABLE "orders" ADD COLUMN "stripe_charge_refunds" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "stripe_refund_requested_intent_id" text;--> statement-breakpoint
ALTER TABLE "recipients" ADD COLUMN "refunded_at" timestamp with time zone;
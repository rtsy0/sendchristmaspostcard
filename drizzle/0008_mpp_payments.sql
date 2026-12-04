ALTER TABLE "orders" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "mpp_attempted_at" timestamp with time zone;--> statement-breakpoint
-- Every payment recorded before machine payments came from Stripe Checkout, including one awaiting a whole refund.
-- Idempotent: re-run it after the deploy to cover orders the previous release paid in between.
UPDATE "orders" SET "payment_method" = 'checkout'
WHERE "payment_method" IS NULL AND ("stripe_payment_intent_id" IS NOT NULL OR "stripe_refund_requested_intent_id" IS NOT NULL);

ALTER TABLE "orders" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "mpp_attempted_at" timestamp with time zone;--> statement-breakpoint
-- Every PaymentIntent recorded before machine payments came from Stripe Checkout.
UPDATE "orders" SET "payment_method" = 'checkout' WHERE "stripe_payment_intent_id" IS NOT NULL;

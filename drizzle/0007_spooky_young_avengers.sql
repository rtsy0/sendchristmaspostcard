ALTER TABLE "orders" ADD COLUMN "terminal_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "sweep_checked_at" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
UPDATE "orders" SET "terminal_at" = "updated_at"
WHERE "status" IN ('mailed', 'refunded', 'cancelled', 'failed', 'expired');

ALTER TABLE "orders" ADD COLUMN "payment_status" text DEFAULT 'pending' NOT NULL;
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_method" text;
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_id" text;
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "paid_at" timestamp;
--> statement-breakpoint
UPDATE "products"
SET
  "current_price" = COALESCE("current_price", "price"),
  "quantity_available" = COALESCE("quantity_available", "quantity"),
  "last_price_updated" = COALESCE("last_price_updated", now());

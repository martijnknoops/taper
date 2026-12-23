ALTER TABLE "discount_codes" ADD COLUMN "kind" text DEFAULT 'eindprijs' NOT NULL;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD COLUMN "amount_cents" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD COLUMN "applies_to" text DEFAULT 'zonder_lijst' NOT NULL;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_kind_check" CHECK ("discount_codes"."kind" in ('eindprijs', 'bedrag'));--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_amount_check" CHECK ("discount_codes"."amount_cents" between 100 and 20000);--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_applies_to_check" CHECK ("discount_codes"."applies_to" in ('zonder_lijst', 'met_lijst', 'beide'));
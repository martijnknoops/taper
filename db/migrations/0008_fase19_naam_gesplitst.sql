-- Phase 19: first and last name apart in the gift card (buyer and recipient) and the contact form.
-- Written by hand on top of `drizzle-kit generate`: existing rows are filled in before NOT NULL is set.
-- Existing names go into the first name as a whole and the last name stays empty: nothing is guessed (a split on a space
-- goes wrong with "Van den Berg" or "Anne Marie"), and the full name reads exactly the same. `name` itself stays as it was.
-- No new tables, so no new RLS (both tables have it since 0000/0007).
ALTER TABLE "contact_requests" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "contact_requests" ADD COLUMN "last_name" text;--> statement-breakpoint
UPDATE "contact_requests" SET "first_name" = btrim("name"), "last_name" = '';--> statement-breakpoint
ALTER TABLE "contact_requests" ALTER COLUMN "first_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_requests" ALTER COLUMN "last_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gift_cards" ADD COLUMN "buyer_first_name" text;--> statement-breakpoint
ALTER TABLE "gift_cards" ADD COLUMN "buyer_last_name" text;--> statement-breakpoint
ALTER TABLE "gift_cards" ADD COLUMN "recipient_first_name" text;--> statement-breakpoint
ALTER TABLE "gift_cards" ADD COLUMN "recipient_last_name" text;--> statement-breakpoint
UPDATE "gift_cards" SET
  "buyer_first_name" = btrim("buyer_name"), "buyer_last_name" = '',
  "recipient_first_name" = btrim("recipient_name"), "recipient_last_name" = '';--> statement-breakpoint
ALTER TABLE "gift_cards" ALTER COLUMN "buyer_first_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gift_cards" ALTER COLUMN "buyer_last_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gift_cards" ALTER COLUMN "recipient_first_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "gift_cards" ALTER COLUMN "recipient_last_name" SET NOT NULL;

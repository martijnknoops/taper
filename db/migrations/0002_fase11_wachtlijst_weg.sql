-- Phase 11: the waiting list is removed. First the mail log rows that only belong to the waiting list,
-- then the link column, then the table. Written by hand on top of `drizzle-kit generate` (the generated order
-- dropped the table with CASCADE before dropping the constraint, which then no longer exists).
DELETE FROM "email_log" WHERE "type" = 'wachtlijst_bevestiging' OR ("waitlist_id" IS NOT NULL AND "order_id" IS NULL AND "contact_request_id" IS NULL);--> statement-breakpoint
ALTER TABLE "email_log" DROP CONSTRAINT IF EXISTS "email_log_waitlist_id_waitlist_id_fk";--> statement-breakpoint
ALTER TABLE "email_log" DROP COLUMN "waitlist_id";--> statement-breakpoint
DROP TABLE "waitlist";

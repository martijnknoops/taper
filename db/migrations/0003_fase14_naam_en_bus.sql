-- Phase 14: first and last name apart, and house number + box number apart in the addresses (JSON).
-- Written by hand on top of `drizzle-kit generate`: existing orders are filled in before NOT NULL is set.
-- Existing names follow the old rule (last word = last name); `name` itself stays as it was. Existing streets keep the
-- whole line in "street" with an empty "houseNumber", so nothing is guessed and the address reads exactly the same.
ALTER TABLE "orders" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "last_name" text;--> statement-breakpoint
UPDATE "orders" SET
  "first_name" = regexp_replace(btrim("name"), '\s+\S+$', ''),
  "last_name" = CASE WHEN btrim("name") ~ '\s' THEN substring(btrim("name") from '\S+$') ELSE '' END;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "first_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "last_name" SET NOT NULL;--> statement-breakpoint
UPDATE "orders" SET "billing_address" = ("billing_address" - 'name') || jsonb_build_object(
  'firstName', regexp_replace(btrim("billing_address"->>'name'), '\s+\S+$', ''),
  'lastName', CASE WHEN btrim("billing_address"->>'name') ~ '\s' THEN substring(btrim("billing_address"->>'name') from '\S+$') ELSE '' END,
  'houseNumber', '',
  'addition', '')
WHERE "billing_address"->>'name' IS NOT NULL;--> statement-breakpoint
UPDATE "orders" SET "shipping_address" = ("shipping_address" - 'name') || jsonb_build_object(
  'firstName', regexp_replace(btrim("shipping_address"->>'name'), '\s+\S+$', ''),
  'lastName', CASE WHEN btrim("shipping_address"->>'name') ~ '\s' THEN substring(btrim("shipping_address"->>'name') from '\S+$') ELSE '' END,
  'houseNumber', '',
  'addition', '')
WHERE "shipping_address"->>'name' IS NOT NULL;

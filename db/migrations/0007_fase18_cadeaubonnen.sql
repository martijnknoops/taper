CREATE TABLE "gift_card_moves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gift_card_id" uuid NOT NULL,
	"type" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"order_id" uuid,
	"actor" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gift_card_moves" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gift_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"access_token" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"buyer_name" text NOT NULL,
	"buyer_email" text NOT NULL,
	"recipient_name" text NOT NULL,
	"message" text,
	"send_to" text NOT NULL,
	"recipient_email" text,
	"send_on" date,
	"valid_months" integer NOT NULL,
	"mollie_payment_id" text,
	"payment_status" text DEFAULT 'open' NOT NULL,
	"payment_attempts" integer DEFAULT 0 NOT NULL,
	"paid_at" timestamp with time zone,
	"code" text,
	"expires_on" date,
	"balance_cents" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_cards_balance_check" CHECK ("gift_cards"."balance_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "gift_cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contact_requests" ADD COLUMN "subject" text DEFAULT 'samenwerking' NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_requests" ADD COLUMN "order_number" text;--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN "gift_card_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "gift_card_code" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "gift_card_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "gift_card_moves" ADD CONSTRAINT "gift_card_moves_gift_card_id_gift_cards_id_fk" FOREIGN KEY ("gift_card_id") REFERENCES "public"."gift_cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_moves" ADD CONSTRAINT "gift_card_moves_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gift_card_moves_card_idx" ON "gift_card_moves" USING btree ("gift_card_id","created_at");--> statement-breakpoint
CREATE INDEX "gift_card_moves_order_idx" ON "gift_card_moves" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gift_cards_code_idx" ON "gift_cards" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "gift_cards_mollie_idx" ON "gift_cards" USING btree ("mollie_payment_id");--> statement-breakpoint
CREATE INDEX "gift_cards_created_idx" ON "gift_cards" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "email_log" ADD CONSTRAINT "email_log_gift_card_id_gift_cards_id_fk" FOREIGN KEY ("gift_card_id") REFERENCES "public"."gift_cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_log_gift_card_idx" ON "email_log" USING btree ("gift_card_id");
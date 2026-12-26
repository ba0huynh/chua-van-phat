CREATE TABLE "bank_qr" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"image" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "busy_day" (
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "busy_day_user_id_date_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
CREATE TABLE "swap_offer" (
	"request_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "swap_offer_request_id_user_id_pk" PRIMARY KEY("request_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "swap_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"requester_id" uuid NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"helper_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "duty_shift" ADD COLUMN "swapped_from_id" uuid;--> statement-breakpoint
ALTER TABLE "bank_qr" ADD CONSTRAINT "bank_qr_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "busy_day" ADD CONSTRAINT "busy_day_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_offer" ADD CONSTRAINT "swap_offer_request_id_swap_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."swap_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_offer" ADD CONSTRAINT "swap_offer_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_request" ADD CONSTRAINT "swap_request_requester_id_user_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_request" ADD CONSTRAINT "swap_request_helper_id_user_id_fk" FOREIGN KEY ("helper_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "swap_request_active_idx" ON "swap_request" USING btree ("date","requester_id") WHERE "swap_request"."status" in ('open', 'accepted', 'paid');--> statement-breakpoint
CREATE INDEX "swap_request_status_idx" ON "swap_request" USING btree ("status");--> statement-breakpoint
ALTER TABLE "duty_shift" ADD CONSTRAINT "duty_shift_swapped_from_id_user_id_fk" FOREIGN KEY ("swapped_from_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
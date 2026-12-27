ALTER TABLE "duty_reminder" ADD COLUMN "type" text DEFAULT 'house' NOT NULL;--> statement-breakpoint
ALTER TABLE "duty_rotation" ADD COLUMN "type" text DEFAULT 'house' NOT NULL;--> statement-breakpoint
ALTER TABLE "duty_shift" ADD COLUMN "type" text DEFAULT 'house' NOT NULL;--> statement-breakpoint
DROP INDEX "duty_shift_user_id_date_idx";--> statement-breakpoint
ALTER TABLE "duty_reminder" DROP CONSTRAINT "duty_reminder_date_kind_user_id_pk";--> statement-breakpoint
ALTER TABLE "duty_rotation" DROP CONSTRAINT "duty_rotation_pkey";--> statement-breakpoint
ALTER TABLE "duty_shift" DROP CONSTRAINT "duty_shift_pkey";--> statement-breakpoint
ALTER TABLE "duty_reminder" ADD CONSTRAINT "duty_reminder_type_date_kind_user_id_pk" PRIMARY KEY("type","date","kind","user_id");--> statement-breakpoint
ALTER TABLE "duty_rotation" ADD CONSTRAINT "duty_rotation_type_user_id_pk" PRIMARY KEY("type","user_id");--> statement-breakpoint
ALTER TABLE "duty_shift" ADD CONSTRAINT "duty_shift_type_date_pk" PRIMARY KEY("type","date");--> statement-breakpoint
CREATE INDEX "duty_shift_type_user_id_date_idx" ON "duty_shift" USING btree ("type","user_id","date");

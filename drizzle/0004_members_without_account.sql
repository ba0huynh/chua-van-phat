ALTER TABLE "user" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
-- People added before this change got a made-up address that nobody can use.
UPDATE "user" SET "email" = NULL, "password_hash" = NULL, "role" = 'user' WHERE "email" LIKE '%@chuavanphat.invalid';--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_account_check" CHECK (("user"."email" is null) = ("user"."password_hash" is null));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_unlinked_role_check" CHECK ("user"."email" is not null or "user"."role" = 'user');
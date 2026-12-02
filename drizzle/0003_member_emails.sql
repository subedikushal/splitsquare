ALTER TABLE "group_members" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_notify" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "group_members_group_email_idx" ON "group_members" USING btree ("group_id","email") WHERE "group_members"."email" is not null;--> statement-breakpoint
CREATE INDEX "group_members_email_idx" ON "group_members" USING btree ("email");
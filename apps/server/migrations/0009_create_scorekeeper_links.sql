CREATE TABLE "scorekeeper_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"division_id" uuid NOT NULL,
	"seed" text NOT NULL,
	"token_hash" text NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "scorekeeper_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "scorekeeper_links" ADD CONSTRAINT "scorekeeper_links_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorekeeper_links" ADD CONSTRAINT "scorekeeper_links_division_id_divisions_id_fk" FOREIGN KEY ("division_id") REFERENCES "public"."divisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scorekeeper_links_working_unique" ON "scorekeeper_links" USING btree ("division_id") WHERE "scorekeeper_links"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "scorekeeper_links_tournament_id_idx" ON "scorekeeper_links" USING btree ("tournament_id");
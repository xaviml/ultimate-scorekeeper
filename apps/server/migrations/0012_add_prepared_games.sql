DROP INDEX "scorekeeper_links_working_unique";--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "prepared" jsonb;--> statement-breakpoint
ALTER TABLE "scorekeeper_links" ADD COLUMN "game_id" uuid;--> statement-breakpoint
ALTER TABLE "scorekeeper_links" ADD CONSTRAINT "scorekeeper_links_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scorekeeper_links_division_working_unique" ON "scorekeeper_links" USING btree ("division_id") WHERE "scorekeeper_links"."revoked_at" is null and "scorekeeper_links"."game_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "scorekeeper_links_game_working_unique" ON "scorekeeper_links" USING btree ("game_id") WHERE "scorekeeper_links"."revoked_at" is null;
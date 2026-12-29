ALTER TABLE "games" ADD COLUMN "team_a_id" uuid;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "team_b_id" uuid;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_team_a_id_teams_id_fk" FOREIGN KEY ("team_a_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_team_b_id_teams_id_fk" FOREIGN KEY ("team_b_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "games_team_a_id_idx" ON "games" USING btree ("team_a_id");--> statement-breakpoint
CREATE INDEX "games_team_b_id_idx" ON "games" USING btree ("team_b_id");
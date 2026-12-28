CREATE TABLE "game_events" (
	"tournament_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"order" integer NOT NULL,
	"id" text NOT NULL,
	"format" integer NOT NULL,
	"rules" integer NOT NULL,
	"control" integer NOT NULL,
	"at_ms" bigint NOT NULL,
	"action" json NOT NULL,
	CONSTRAINT "game_events_game_id_order_pk" PRIMARY KEY("game_id","order"),
	CONSTRAINT "game_events_game_id_id_unique" UNIQUE("game_id","id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"division_id" uuid NOT NULL,
	"control" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game_events" ADD CONSTRAINT "game_events_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_events" ADD CONSTRAINT "game_events_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_division_id_divisions_id_fk" FOREIGN KEY ("division_id") REFERENCES "public"."divisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_events_tournament_id_idx" ON "game_events" USING btree ("tournament_id");--> statement-breakpoint
CREATE INDEX "games_tournament_id_idx" ON "games" USING btree ("tournament_id");--> statement-breakpoint
CREATE INDEX "games_division_id_idx" ON "games" USING btree ("division_id");
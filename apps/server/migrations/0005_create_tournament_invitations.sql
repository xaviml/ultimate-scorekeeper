-- "If not exists": the preview of this change's pull request already had the table,
-- from when this migration came before the teams' one.
CREATE TABLE IF NOT EXISTS "tournament_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tournament_invitations_tournament_id_email_unique" UNIQUE("tournament_id","email"),
	CONSTRAINT "tournament_invitations_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tournament_invitations_email_idx" ON "tournament_invitations" USING btree ("email");

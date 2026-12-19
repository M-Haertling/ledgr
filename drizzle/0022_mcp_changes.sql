-- A log of every change agents make through the MCP endpoint (/api/mcp): the caller (its MCP_TOKENS name),
-- the tool, its arguments, whether it worked and what it returned. The read-only house_agent role reads it
-- through default privileges, like every table this login creates.
CREATE TABLE IF NOT EXISTS "mcp_changes" (
	"id" serial PRIMARY KEY NOT NULL,
	"caller" text NOT NULL,
	"tool" text NOT NULL,
	"args" jsonb NOT NULL,
	"ok" boolean NOT NULL,
	"result" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mcp_changes_created_at_idx" ON "mcp_changes" ("created_at");

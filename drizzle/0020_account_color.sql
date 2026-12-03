-- Each account gets a stored color for its dot (previously derived in the UI
-- from id % 8). Backfill with exactly the colors the UI showed, so existing
-- accounts look the same; NULL renders as the neutral swatch.
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "color" text;
--> statement-breakpoint
UPDATE "accounts"
SET "color" = (ARRAY['#2563eb', '#059669', '#d97706', '#9333ea', '#db2777', '#0891b2', '#65a30d', '#ea580c'])[("id" % 8) + 1]
WHERE "color" IS NULL;

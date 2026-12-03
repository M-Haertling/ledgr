-- Rename the activity status "TODO" to sentence-case "To do" (UI convention).
-- Idempotent: re-running finds nothing left to rename.
UPDATE "activities" SET "status" = 'To do' WHERE "status" = 'TODO';
--> statement-breakpoint
UPDATE "activity_updates" SET "new_status" = 'To do' WHERE "new_status" = 'TODO';
--> statement-breakpoint
ALTER TABLE "activities" ALTER COLUMN "status" SET DEFAULT 'To do';

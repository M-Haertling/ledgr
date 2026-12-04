-- Identical transactions on the same day (two $5 coffees, a purchase and its
-- same-day refund) used to collide on the dedup key, so the second one was
-- silently skipped on upload. The key now includes the direction (is_credit) and
-- an occurrence number: the first identical row is 0, the next 1, and so on.
-- Existing rows were unique on the old key, so they all keep occurrence 0.
ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "occurrence" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "transactions_dedup";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "transactions_dedup" ON "transactions" ("account_id","date","description","amount","is_credit","occurrence") WHERE "parent_transaction_id" IS NULL;

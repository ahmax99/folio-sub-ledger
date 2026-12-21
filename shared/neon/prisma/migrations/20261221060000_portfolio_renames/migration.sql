-- Rename records (docs/decisions/2026-12-21-portfolio-rename-records.md).
-- CreateTable
CREATE TABLE "portfolio_renames" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "member_id" UUID,
    "old_name" TEXT NOT NULL,
    "new_name" TEXT NOT NULL,
    -- Database clock, read at insert (after the rename's lock); UTC like every other timestamp column.
    "renamed_at" TIMESTAMP(6) NOT NULL DEFAULT (clock_timestamp() AT TIME ZONE 'UTC'),
    -- Tie-break for equal times: renames of one portfolio are serialized, so seq follows the chain.
    "seq" BIGINT GENERATED ALWAYS AS IDENTITY,

    CONSTRAINT "portfolio_renames_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_renames_org_id_id_key" ON "portfolio_renames"("org_id", "id");
CREATE INDEX "portfolio_renames_org_id_portfolio_id_renamed_at_seq_idx" ON "portfolio_renames"("org_id", "portfolio_id", "renamed_at", "seq");

-- AddForeignKey
ALTER TABLE "portfolio_renames" ADD CONSTRAINT "portfolio_renames_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- NO ACTION, not CASCADE: a portfolio with renames can't be deleted, yet the firm cascade (checked afterwards) still is.
ALTER TABLE "portfolio_renames" ADD CONSTRAINT "portfolio_renames_org_id_portfolio_id_fkey" FOREIGN KEY ("org_id", "portfolio_id") REFERENCES "portfolios"("org_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Nulls only its own column: plain SET NULL would also null org_id and fail.
ALTER TABLE "portfolio_renames" ADD CONSTRAINT "portfolio_renames_org_id_member_id_fkey" FOREIGN KEY ("org_id", "member_id") REFERENCES "users"("org_id", "id") ON DELETE SET NULL ("member_id") ON UPDATE NO ACTION;

-- Insert-only for the app: the default privileges grant UPDATE and DELETE, so take everything and grant back two.
REVOKE ALL ON "portfolio_renames" FROM folio_app;
GRANT SELECT, INSERT ON "portfolio_renames" TO folio_app;

ALTER TABLE "portfolio_renames" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "portfolio_renames" FORCE ROW LEVEL SECURITY;

CREATE POLICY "organization_isolation" ON "portfolio_renames"
  USING ("org_id" = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK ("org_id" = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- A record always starts with its member; a CHECK would also block the SET NULL above, which runs as the owner outside RLS.
CREATE POLICY "member_required" ON "portfolio_renames" AS RESTRICTIVE FOR INSERT
  WITH CHECK ("member_id" IS NOT NULL);

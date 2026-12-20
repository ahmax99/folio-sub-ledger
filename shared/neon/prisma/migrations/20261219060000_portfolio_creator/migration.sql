-- Null for portfolios created before this column, and after the creator's users row is deleted.
ALTER TABLE "portfolios" ADD COLUMN "created_by_member_id" UUID;

-- Nulls only its own column: plain SET NULL would also null org_id and fail.
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_org_id_created_by_member_id_fkey" FOREIGN KEY ("org_id", "created_by_member_id") REFERENCES "users"("org_id", "id") ON DELETE SET NULL ("created_by_member_id") ON UPDATE CASCADE;

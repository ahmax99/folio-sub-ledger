-- CreateTable
CREATE TABLE "portfolios" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portfolios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portfolios_org_id_id_key" ON "portfolios"("org_id", "id");

-- Names are unique per firm, case-insensitively; the API stores NFC, so composed and decomposed forms collide.
-- Not expressible in schema.prisma. It also serves the firm's list query.
CREATE UNIQUE INDEX "portfolios_org_id_lower_name_key" ON "portfolios"("org_id", lower("name"));

-- AddForeignKey
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- folio_app reaches the table through the default privileges; granted explicitly so the intent is visible.
GRANT SELECT, INSERT, UPDATE, DELETE ON "portfolios" TO folio_app;

ALTER TABLE "portfolios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "portfolios" FORCE ROW LEVEL SECURITY;

CREATE POLICY "organization_isolation" ON "portfolios"
  USING ("org_id" = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK ("org_id" = NULLIF(current_setting('app.org_id', true), '')::uuid);

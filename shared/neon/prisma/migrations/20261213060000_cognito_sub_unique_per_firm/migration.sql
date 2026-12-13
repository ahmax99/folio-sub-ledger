-- One identity may belong to several firms, once per firm (docs/decisions/2026-12-05-several-firms-per-user.md).
-- RLS on users is unchanged: own_identity already lets a caller read all of their own rows.

-- DropIndex
DROP INDEX "users_cognito_sub_key";

-- CreateIndex
CREATE UNIQUE INDEX "users_org_id_cognito_sub_key" ON "users"("org_id", "cognito_sub");

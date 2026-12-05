-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'REPLACED');

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "email" TEXT,
    "role" "Role" NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "invited_by_member_id" UUID,
    "accepted_by_user_id" UUID,
    "revoked_by_member_id" UUID,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id"),
    -- Prisma cannot express this; an invitation never grants the Owner role.
    CONSTRAINT "invitations_role_invitable" CHECK ("role" <> 'OWNER')
);

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_org_id_status_expires_at_idx" ON "invitations"("org_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "invitations_org_id_created_at_idx" ON "invitations"("org_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_org_id_id_key" ON "invitations"("org_id", "id");

-- One pending invitation per firm and email. Not expressible in schema.prisma.
CREATE UNIQUE INDEX "invitations_org_id_email_pending_key" ON "invitations"("org_id", "email") WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The member FKs null only their own column: plain SET NULL would also null org_id and fail.
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_org_id_invited_by_member_id_fkey" FOREIGN KEY ("org_id", "invited_by_member_id") REFERENCES "users"("org_id", "id") ON DELETE SET NULL ("invited_by_member_id") ON UPDATE CASCADE;

ALTER TABLE "invitations" ADD CONSTRAINT "invitations_org_id_accepted_by_user_id_fkey" FOREIGN KEY ("org_id", "accepted_by_user_id") REFERENCES "users"("org_id", "id") ON DELETE SET NULL ("accepted_by_user_id") ON UPDATE CASCADE;

ALTER TABLE "invitations" ADD CONSTRAINT "invitations_org_id_revoked_by_member_id_fkey" FOREIGN KEY ("org_id", "revoked_by_member_id") REFERENCES "users"("org_id", "id") ON DELETE SET NULL ("revoked_by_member_id") ON UPDATE CASCADE;

-- folio_app reaches the table through the default privileges; granted explicitly so the intent is visible.
GRANT SELECT, INSERT, UPDATE, DELETE ON "invitations" TO folio_app;

ALTER TABLE "invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitations" FORCE ROW LEVEL SECURITY;

CREATE POLICY "organization_isolation" ON "invitations"
  USING ("org_id" = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK ("org_id" = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- The invitation token holder (2026-12-05-invitation-token-binds-firm.md): reads and accepts one firm's
-- invitation, adds the invitee's users row, and sees only the firm's id and name. Nothing else.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'folio_invitee') THEN
    CREATE ROLE folio_invitee NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

GRANT folio_invitee TO CURRENT_USER;

GRANT USAGE ON SCHEMA public TO folio_invitee;
-- Column-level: accepting may change only these, whatever the code does.
GRANT SELECT ON "invitations" TO folio_invitee;
GRANT UPDATE ("status", "accepted_at", "accepted_by_user_id", "email") ON "invitations" TO folio_invitee;
GRANT INSERT ON "users" TO folio_invitee;
GRANT SELECT ("id", "name") ON "organizations" TO folio_invitee;

GRANT folio_invitee TO folio_runtime_a, folio_runtime_b WITH INHERIT FALSE, SET TRUE;

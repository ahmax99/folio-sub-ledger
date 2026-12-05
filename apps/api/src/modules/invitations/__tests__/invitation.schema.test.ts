import { describe, expect, it } from 'vite-plus/test'

import { ownerPrisma } from '@/test/db.js'
import { addAnalyst, seedOwner } from '@/test/fixtures.js'

const pending = (orgId: string, overrides: Record<string, unknown> = {}) => ({
  orgId,
  email: 'invitee@example.com',
  role: 'ANALYST' as const,
  tokenHash: `hash-${crypto.randomUUID()}`,
  expiresAt: new Date(Date.now() + 60_000),
  ...overrides
})

describe('invitations table', () => {
  it('deletes a firm invitations when the firm is deleted', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.invitation.create({ data: pending(orgId) })

    await ownerPrisma.organization.delete({ where: { id: orgId } })

    expect(await ownerPrisma.invitation.count()).toBe(0)
  })

  it('nulls only invited_by_member_id when the inviting member is deleted', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)
    const invitation = await ownerPrisma.invitation.create({
      data: pending(orgId, { invitedByMemberId: analyst.id })
    })

    await ownerPrisma.user.delete({ where: { id: analyst.id } })

    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({ orgId, invitedByMemberId: null })
  })

  it('allows only one pending invitation per firm and email', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.invitation.create({ data: pending(orgId) })

    await expect(
      ownerPrisma.invitation.create({ data: pending(orgId) })
    ).rejects.toThrow()
    await expect(
      ownerPrisma.invitation.create({
        data: pending(orgId, { status: 'REVOKED' })
      })
    ).resolves.toBeDefined()
  })

  it('rejects an invitation for the Owner role', async () => {
    const { orgId } = await seedOwner()

    await expect(
      ownerPrisma.invitation.create({ data: pending(orgId, { role: 'OWNER' }) })
    ).rejects.toThrow()
  })

  it('folio_invitee is neither superuser nor BYPASSRLS and cannot log in', async () => {
    const [role] = await ownerPrisma.$queryRaw<
      { rolsuper: boolean; rolbypassrls: boolean; rolcanlogin: boolean }[]
    >`SELECT rolsuper, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname = 'folio_invitee'`

    expect(role).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcanlogin: false
    })
  })
})

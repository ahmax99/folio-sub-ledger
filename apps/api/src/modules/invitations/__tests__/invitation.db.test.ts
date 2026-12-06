import { prisma } from '@shared/neon'
import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it } from 'vite-plus/test'

import { InvitationDb } from '@/modules/invitations/invitation.db.js'
import { ownerPrisma } from '@/test/db.js'
import { seedInvitation, seedOwner } from '@/test/fixtures.js'

const asInvitee = (orgId: string, sql: string) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL ROLE folio_invitee')
    await tx.$executeRaw`SELECT set_config('app.org_id', ${orgId}, true)`

    return tx.$queryRawUnsafe(sql)
  })

const newUser = () => ({
  id: uuidv7(),
  cognitoSub: 'invitee-sub',
  email: 'invitee@example.com',
  name: 'Invitee User',
  role: 'ANALYST' as const
})

describe('folio_invitee', () => {
  it('cannot read users', async () => {
    const { orgId } = await seedOwner()

    await expect(asInvitee(orgId, 'SELECT id FROM users')).rejects.toThrow(
      /permission denied/
    )
  })

  it('cannot read an organization column other than id and name', async () => {
    const { orgId } = await seedOwner()

    await expect(
      asInvitee(orgId, 'SELECT created_at FROM organizations')
    ).rejects.toThrow(/permission denied/)
  })

  it('can change only the accept columns of an invitation', async () => {
    const { orgId } = await seedOwner()
    await seedInvitation(orgId)

    await expect(
      asInvitee(orgId, `UPDATE invitations SET role = 'OWNER'`)
    ).rejects.toThrow(/permission denied/)
    await expect(
      asInvitee(orgId, `UPDATE invitations SET token_hash = 'x'`)
    ).rejects.toThrow(/permission denied/)
  })

  it('reads only the bound firm name', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')

    expect(await asInvitee(a.orgId, 'SELECT name FROM organizations')).toEqual([
      { name: 'Firm A' }
    ])
  })
})

describe('InvitationDb', () => {
  it('finds the invitation and its firm name by token hash', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    const { invitation, tokenHash } = await seedInvitation(orgId)

    const found = await InvitationDb.findByTokenHash(orgId, tokenHash)

    expect(found._unsafeUnwrap()).toMatchObject({
      id: invitation.id,
      orgId,
      email: 'invitee@example.com',
      role: 'ANALYST',
      status: 'PENDING',
      organization: { name: 'Firm A' }
    })
  })

  it('does not return another firm invitation for its hash', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const { tokenHash } = await seedInvitation(b.orgId)

    const found = await InvitationDb.findByTokenHash(a.orgId, tokenHash)

    expect(found._unsafeUnwrap()).toBeNull()
  })

  it('accept inserts the user and marks the invitation accepted with email NULL', async () => {
    const { orgId } = await seedOwner()
    const { invitation, tokenHash } = await seedInvitation(orgId)
    const user = newUser()

    const result = await InvitationDb.accept({
      orgId: orgId,
      invitationId: invitation.id,
      tokenHash,
      newUser: user
    })

    expect(result._unsafeUnwrap()).toBe('accepted')
    expect(
      await ownerPrisma.user.findUniqueOrThrow({ where: { id: user.id } })
    ).toMatchObject({ orgId, role: 'ANALYST', cognitoSub: 'invitee-sub' })
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({
      status: 'ACCEPTED',
      email: null,
      acceptedByUserId: user.id
    })
  })

  it('accept returns already_member and writes nothing when the identity is in the firm', async () => {
    const { orgId } = await seedOwner()
    const { invitation, tokenHash } = await seedInvitation(orgId, {
      email: 'test@example.com'
    })

    const result = await InvitationDb.accept({
      orgId: orgId,
      invitationId: invitation.id,
      tokenHash,
      newUser: { ...newUser(), cognitoSub: 'test-sub' }
    })

    expect(result._unsafeUnwrap()).toBe('already_member')
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({ status: 'PENDING' })
  })

  it('accept on an already-accepted invitation rolls back the user insert', async () => {
    const { orgId } = await seedOwner()
    const { invitation, tokenHash } = await seedInvitation(orgId, {
      status: 'ACCEPTED'
    })
    const user = newUser()

    const result = await InvitationDb.accept({
      orgId: orgId,
      invitationId: invitation.id,
      tokenHash,
      newUser: user
    })

    expect(result._unsafeUnwrap()).toBe('lost_race')
    expect(await ownerPrisma.user.count({ where: { id: user.id } })).toBe(0)
  })

  it('findByTokenHash writes nothing, even for an expired invitation', async () => {
    const { orgId } = await seedOwner()
    const expired = await seedInvitation(orgId, {
      expiresAt: new Date(Date.now() - 60_000)
    })

    await InvitationDb.findByTokenHash(orgId, expired.tokenHash)

    const row = await ownerPrisma.invitation.findUniqueOrThrow({
      where: { id: expired.invitation.id }
    })
    expect(row.email).toBe('invitee@example.com')
  })

  it('accept nulls only expired pending emails in the bound firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const past = new Date(Date.now() - 60_000)
    const expiredA = await seedInvitation(a.orgId, {
      email: 'expired@example.com',
      expiresAt: past
    })
    const liveA = await seedInvitation(a.orgId, { email: 'live@example.com' })
    const expiredB = await seedInvitation(b.orgId, { expiresAt: past })
    const accepted = await seedInvitation(a.orgId)

    await InvitationDb.accept({
      orgId: a.orgId,
      invitationId: accepted.invitation.id,
      tokenHash: accepted.tokenHash,
      newUser: newUser()
    })

    const emailOf = async (id: string) =>
      (await ownerPrisma.invitation.findUniqueOrThrow({ where: { id } })).email
    expect(await emailOf(expiredA.invitation.id)).toBeNull()
    expect(await emailOf(liveA.invitation.id)).toBe('live@example.com')
    expect(await emailOf(expiredB.invitation.id)).toBe('invitee@example.com')
  })
})

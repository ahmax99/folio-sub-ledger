import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it, vi } from 'vite-plus/test'

import { logger } from '@/config/logger.js'
import { invitationController } from '@/modules/invitations/invitation.controller.js'
import { ownerPrisma } from '@/test/db.js'
import { addAnalyst, seedInvitation, seedOwner, send } from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

const lookup = (token: string) =>
  send(invitationController, 'POST', '/invitations/lookup', {
    body: { token }
  })

const accept = (token: string, as: Token = 'invitee-token') =>
  send(invitationController, 'POST', '/invitations/accept', {
    token: as,
    body: { token }
  })

const responseOf = async (res: Response) => ({
  status: res.status,
  body: await res.text()
})

const unknownTokenResponse = () =>
  lookup(`${uuidv7()}.${'a'.repeat(43)}`).then(responseOf)

const inviteeRows = () =>
  ownerPrisma.user.count({ where: { cognitoSub: 'invitee-sub' } })

describe('POST /invitations/lookup', () => {
  it('returns firm name, role and expiry for a valid token', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    const { invitation, token } = await seedInvitation(orgId, {
      role: 'REVIEWER'
    })

    const res = await lookup(token)

    expect(res.status).toBe(200)
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({
      organizationName: 'Firm A',
      role: 'REVIEWER',
      expiresAt: invitation.expiresAt.toISOString()
    })
  })

  it('gives identical 404 responses for an unknown firm, a wrong secret and a malformed token', async () => {
    const { orgId } = await seedOwner()
    await seedInvitation(orgId)

    const unknownFirm = await unknownTokenResponse()
    const wrongSecret = await lookup(`${orgId}.${'b'.repeat(43)}`).then(
      responseOf
    )
    const malformed = await lookup('not-a-token').then(responseOf)

    expect(unknownFirm.status).toBe(404)
    expect(wrongSecret).toEqual(unknownFirm)
    expect(malformed).toEqual(unknownFirm)
    expect(unknownFirm.body).not.toContain('Test Firm')
  })
})

describe('POST /invitations/accept', () => {
  it('by the invited, verified email joins the firm with the invited role', async () => {
    const { orgId } = await seedOwner()
    const { invitation, token } = await seedInvitation(orgId, {
      role: 'REVIEWER'
    })

    const res = await accept(token)

    expect(res.status).toBe(200)
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    expect(await res.json()).toEqual({ orgId, role: 'REVIEWER' })
    expect(
      await ownerPrisma.user.findUniqueOrThrow({
        where: { orgId_cognitoSub: { orgId, cognitoSub: 'invitee-sub' } }
      })
    ).toMatchObject({
      orgId,
      role: 'REVIEWER',
      email: 'invitee@example.com',
      name: 'Invitee User'
    })
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({ status: 'ACCEPTED', email: null })
  })

  it.each([
    ['used', { status: 'ACCEPTED' as const }],
    ['expired', { expiresAt: new Date(Date.now() - 60_000) }],
    ['revoked', { status: 'REVOKED' as const }]
  ])('refuses a %s invitation with the unknown-token 404', async (_, state) => {
    const { orgId } = await seedOwner()
    const { token } = await seedInvitation(orgId, state)

    const res = await accept(token).then(responseOf)

    expect(res).toEqual(await unknownTokenResponse())
    expect(await inviteeRows()).toBe(0)
  })

  it('refuses a different email with 403 and creates no row', async () => {
    const { orgId } = await seedOwner()
    const { token } = await seedInvitation(orgId, {
      email: 'someone-else@example.com'
    })

    const res = await accept(token)

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({
      error: {
        message:
          'This invitation was sent to a different email address. Sign in with that address.'
      }
    })
    expect(await inviteeRows()).toBe(0)
  })

  it('refuses an unverified email with 403 and creates no row', async () => {
    const { orgId } = await seedOwner()
    const { token } = await seedInvitation(orgId, {
      email: 'unverified@example.com'
    })

    const res = await accept(token, 'unverified-token')

    expect(res.status).toBe(403)
    expect(
      await ownerPrisma.user.count({ where: { cognitoSub: 'unverified-sub' } })
    ).toBe(0)
  })

  it('refuses an existing member of the firm with 409 and changes no row', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)
    const { token } = await seedInvitation(orgId, {
      email: 'analyst@example.com',
      role: 'REVIEWER'
    })

    const res = await accept(token, 'analyst-token')

    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({
      error: { message: 'You are already a member of this firm' }
    })
    expect(
      await ownerPrisma.user.findUniqueOrThrow({ where: { id: analyst.id } })
    ).toEqual(analyst)
  })

  it('an identity in another firm accepts, gets a second row in the inviting firm, and its first row is unchanged', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    const { invitation, token } = await seedInvitation(orgId, {
      email: 'other@example.com'
    })

    const res = await accept(token, 'other-token')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ orgId, role: 'ANALYST' })
    expect(
      await ownerPrisma.user.findUniqueOrThrow({ where: { id: other.id } })
    ).toEqual(other)
    expect(
      await ownerPrisma.user.findMany({
        where: { cognitoSub: 'other-sub' },
        select: { orgId: true, role: true }
      })
    ).toEqual(
      expect.arrayContaining([
        { orgId: other.orgId, role: 'OWNER' },
        { orgId, role: 'ANALYST' }
      ])
    )
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({ status: 'ACCEPTED' })
  })

  it('the accept response for an identity in another firm has the same shape as a first-time accept', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')
    const first = await seedInvitation(orgId)
    const second = await seedInvitation(orgId, { email: 'other@example.com' })

    const firstTime = await (await accept(first.token)).json()
    const elsewhere = await (await accept(second.token, 'other-token')).json()

    expect(Object.keys(elsewhere).sort()).toEqual(Object.keys(firstTime).sort())
  })

  it('two concurrent accepts create exactly one users row', async () => {
    const { orgId } = await seedOwner()
    const { token } = await seedInvitation(orgId)

    const statuses = (await Promise.all([accept(token), accept(token)]))
      .map(({ status }) => status)
      .sort((a, b) => a - b)

    expect(statuses[0]).toBe(200)
    expect([404, 409]).toContain(statuses[1])
    expect(await inviteeRows()).toBe(1)
  })

  it('needs authentication', async () => {
    const { orgId } = await seedOwner()
    const { token } = await seedInvitation(orgId)

    const res = await send(
      invitationController,
      'POST',
      '/invitations/accept',
      {
        body: { token }
      }
    )

    expect(res.status).toBe(401)
  })
})

describe('acceptance logging', () => {
  it('logs one Access provisioned event without the token or email', async () => {
    const owner = await seedOwner()
    const { invitation, token } = await seedInvitation(owner.orgId, {
      invitedByMemberId: owner.id
    })
    const info = vi.spyOn(logger, 'info')

    await accept(token)

    const events = info.mock.calls
      .map(([entry]) => entry as Record<string, unknown>)
      .filter(({ msg }) => msg === 'Access provisioned')
    expect(events).toEqual([
      {
        msg: 'Access provisioned',
        actor: 'invitee-sub',
        orgId: owner.orgId,
        role: 'ANALYST',
        invitationId: invitation.id,
        invitedBy: owner.id,
        at: expect.any(String)
      }
    ])
    expect(JSON.stringify(events)).not.toContain(token.split('.')[1])
    info.mockRestore()
  })

  it('logs a refused acceptance with its reason and no token or email', async () => {
    const { orgId } = await seedOwner()
    const { invitation, token } = await seedInvitation(orgId, {
      status: 'REVOKED'
    })
    const info = vi.spyOn(logger, 'info')

    await accept(token)

    const events = info.mock.calls
      .map(([entry]) => entry as Record<string, unknown>)
      .filter(({ msg }) => msg === 'Invitation refused')
    expect(events).toEqual([
      {
        msg: 'Invitation refused',
        reason: 'revoked',
        orgId,
        invitationId: invitation.id,
        actor: 'invitee-sub',
        at: expect.any(String)
      }
    ])
    expect(JSON.stringify(events)).not.toContain('invitee@example.com')
    info.mockRestore()
  })
})

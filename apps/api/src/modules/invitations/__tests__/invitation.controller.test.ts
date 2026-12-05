import { createHash } from 'node:crypto'

import type { CreatedInvitation, InvitationList } from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { logger } from '@/config/logger.js'
import { invitationController } from '@/modules/invitations/invitation.controller.js'
import { invitationTokenDb } from '@/modules/invitations/invitation.db.js'
import { parseInvitationToken } from '@/modules/invitations/invitation.token.js'
import { ownerPrisma } from '@/test/db.js'
import {
  addAnalyst,
  addReviewer,
  seedInvitation,
  seedOwner,
  send
} from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

const call = (method: string, path: string, token?: Token, body?: unknown) =>
  send(invitationController, method, path, { token, body })

const invite = (
  body: unknown = { email: 'invitee@example.com', role: 'ANALYST' },
  token: Token = 'test-token'
) => call('POST', '/invitations', token, body)

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex')

const findByToken = (token: string) => {
  const { orgId, tokenHash } = parseInvitationToken(token)._unsafeUnwrap()
  return invitationTokenDb(orgId).findByTokenHash(tokenHash)
}

describe('POST /invitations', () => {
  it('by an Owner returns 201 with a token, and the row stores only its hash', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')

    const res = await invite()

    expect(res.status).toBe(201)
    const body = (await res.json()) as CreatedInvitation
    expect(body).toMatchObject({
      organizationName: 'Firm A',
      invitation: { email: 'invitee@example.com', role: 'ANALYST' }
    })
    const secret = body.token.split('.')[1]!
    const row = await ownerPrisma.invitation.findUniqueOrThrow({
      where: { id: body.invitation.id }
    })
    expect(row).toMatchObject({ orgId, status: 'PENDING' })
    expect(row.tokenHash).toBe(sha256(secret))
    expect(Object.values(row)).not.toContain(body.token)
    expect(Object.values(row)).not.toContain(secret)
  })

  it.each(['analyst-token', 'reviewer-token'] as const)(
    'by a non-Owner (%s) returns 403',
    async (token) => {
      const { orgId } = await seedOwner()
      await addAnalyst(orgId)
      await addReviewer(orgId)

      const res = await invite(undefined, token)

      expect(res.status).toBe(403)
      expect(await ownerPrisma.invitation.count()).toBe(0)
    }
  )

  it('with role OWNER returns 400', async () => {
    await seedOwner()

    const res = await invite({ email: 'invitee@example.com', role: 'OWNER' })

    expect(res.status).toBe(400)
  })

  it('trims and lowercases the email', async () => {
    await seedOwner()

    const res = await invite({
      email: '  InVitee@Example.COM ',
      role: 'REVIEWER'
    })

    expect(res.status).toBe(201)
    expect(await ownerPrisma.invitation.findFirst()).toMatchObject({
      email: 'invitee@example.com',
      role: 'REVIEWER'
    })
  })

  it('for a member of this firm returns 409 with a clear message', async () => {
    const { orgId } = await seedOwner()
    await addAnalyst(orgId)

    const res = await invite({ email: 'Analyst@example.com', role: 'REVIEWER' })

    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({
      error: { message: 'This person is already a member of your firm' }
    })
  })

  it('for an email in another firm gives the same response as for an unknown email', async () => {
    await seedOwner('test-token', 'Firm A')
    await seedOwner('other-token', 'Firm B')

    const otherFirm = await invite({
      email: 'other@example.com',
      role: 'ANALYST'
    })
    const unknown = await invite({
      email: 'nobody@example.com',
      role: 'ANALYST'
    })

    expect(otherFirm.status).toBe(unknown.status)
    const [a, b] = (await Promise.all([otherFirm.json(), unknown.json()])) as [
      CreatedInvitation,
      CreatedInvitation
    ]
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort())
    expect(Object.keys(a.invitation).sort()).toEqual(
      Object.keys(b.invitation).sort()
    )
    expect(a.organizationName).toBe(b.organizationName)
  })

  it('again for a pending email replaces the old invitation and its token', async () => {
    await seedOwner()
    const first = (await (await invite()).json()) as CreatedInvitation

    const res = await invite()

    expect(res.status).toBe(201)
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: first.invitation.id }
      })
    ).toMatchObject({ status: 'REPLACED', email: null })
    const old = (await findByToken(first.token))._unsafeUnwrap()
    expect(old?.status).toBe('REPLACED')
  })

  it('the 21st invitation in an hour returns 429', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.invitation.createMany({
      data: Array.from({ length: 20 }, (_, i) => ({
        orgId,
        role: 'ANALYST' as const,
        status: 'REVOKED' as const,
        tokenHash: `hourly-${i}`,
        expiresAt: new Date(Date.now() + 60_000)
      }))
    })

    const res = await invite()

    expect(res.status).toBe(429)
  })

  it('the 101st pending invitation returns 429', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.invitation.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        orgId,
        email: `pending-${i}@example.com`,
        role: 'ANALYST' as const,
        tokenHash: `pending-${i}`,
        createdAt: new Date(Date.now() - 2 * 60 * 60_000),
        expiresAt: new Date(Date.now() + 60 * 60_000)
      }))
    })

    const res = await invite()

    expect(res.status).toBe(429)
  })

  it('at the pending limit still replaces a pending invitation to the same email', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.invitation.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        orgId,
        email: `pending-${i}@example.com`,
        role: 'ANALYST' as const,
        tokenHash: `pending-${i}`,
        createdAt: new Date(Date.now() - 2 * 60 * 60_000),
        expiresAt: new Date(Date.now() + 60 * 60_000)
      }))
    })

    const res = await send(invitationController, 'POST', '/invitations', {
      token: 'test-token',
      body: { email: 'pending-0@example.com', role: 'REVIEWER' }
    })

    expect(res.status).toBe(201)
  })
})

describe('GET /invitations', () => {
  it('returns only pending, unexpired invitations of the caller firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const live = await seedInvitation(a.orgId, { email: 'live@example.com' })
    await seedInvitation(a.orgId, { email: null, status: 'REVOKED' })
    await seedInvitation(a.orgId, {
      email: 'old@example.com',
      expiresAt: new Date(Date.now() - 60_000)
    })
    await seedInvitation(b.orgId, { email: 'b@example.com' })

    const res = await call('GET', '/invitations', 'test-token')

    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(((await res.json()) as InvitationList).map(({ id }) => id)).toEqual([
      live.invitation.id
    ])
  })

  it('returns 403 to an Analyst', async () => {
    const { orgId } = await seedOwner()
    await addAnalyst(orgId)

    expect((await call('GET', '/invitations', 'analyst-token')).status).toBe(
      403
    )
  })

  it('nulls the email of an expired invitation of that firm', async () => {
    const { orgId } = await seedOwner()
    const { invitation } = await seedInvitation(orgId, {
      expiresAt: new Date(Date.now() - 60_000)
    })

    await call('GET', '/invitations', 'test-token')

    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({ email: null })
  })
})

describe('DELETE /invitations/:id', () => {
  it('revokes the invitation, nulls its email and its token stops working', async () => {
    const owner = await seedOwner()
    const { invitation, token } = await seedInvitation(owner.orgId)

    const res = await call(
      'DELETE',
      `/invitations/${invitation.id}`,
      'test-token'
    )

    expect(res.status).toBe(204)
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({
      status: 'REVOKED',
      email: null,
      revokedByMemberId: owner.id
    })
    expect((await findByToken(token))._unsafeUnwrap()?.status).toBe('REVOKED')
  })

  it('returns 404 for another firm invitation, the same as an unknown id', async () => {
    await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const { invitation } = await seedInvitation(b.orgId)

    const other = await call(
      'DELETE',
      `/invitations/${invitation.id}`,
      'test-token'
    )
    const unknown = await call(
      'DELETE',
      '/invitations/01938f3e-0000-7000-8000-000000000000',
      'test-token'
    )

    expect(other.status).toBe(404)
    expect(await other.json()).toEqual(await unknown.json())
    expect(
      await ownerPrisma.invitation.findUniqueOrThrow({
        where: { id: invitation.id }
      })
    ).toMatchObject({ status: 'PENDING' })
  })

  it('returns 403 to an Analyst', async () => {
    const { orgId } = await seedOwner()
    await addAnalyst(orgId)
    const { invitation } = await seedInvitation(orgId)

    expect(
      (await call('DELETE', `/invitations/${invitation.id}`, 'analyst-token'))
        .status
    ).toBe(403)
  })
})

describe('invitation logging', () => {
  it('create, replace and revoke each log one event without the email or token', async () => {
    const owner = await seedOwner()
    const info = vi.spyOn(logger, 'info')

    await invite()
    const second = (await (await invite()).json()) as CreatedInvitation
    await call('DELETE', `/invitations/${second.invitation.id}`, 'test-token')

    const events = info.mock.calls
      .map(([entry]) => entry as Record<string, unknown>)
      .filter(({ msg }) => String(msg).startsWith('Invitation'))
    expect(events.map(({ msg }) => msg)).toEqual([
      'Invitation created',
      'Invitation replaced',
      'Invitation created',
      'Invitation revoked'
    ])
    for (const event of events) {
      expect(event).toMatchObject({
        actor: owner.id,
        orgId: owner.orgId,
        role: 'ANALYST',
        outcome: 'ok'
      })
      expect(event).toHaveProperty('invitationId')
      expect(event).toHaveProperty('at')
      expect(JSON.stringify(event)).not.toContain('invitee@example.com')
      expect(JSON.stringify(event)).not.toContain(second.token.split('.')[1])
    }
    info.mockRestore()
  })
})

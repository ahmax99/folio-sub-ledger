import type { Role } from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { logger } from '@/config/logger.js'
import { captureError } from '@/error/utils/captureError.js'
import { cognitoClient } from '@/lib/cognito.js'
import { userController } from '@/modules/users/user.controller.js'
import { ownerPrisma } from '@/test/db.js'
import {
  addAnalyst,
  addOwner,
  addReviewer,
  seedOwner,
  send
} from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

const call = (method: string, path: string, token?: Token, body?: unknown) =>
  send(userController, method, path, { token, body })

const MEMBER_KEYS = ['email', 'id', 'name', 'role']
const LAST_OWNER = 'at least one Owner'
// Races are timing-dependent: repeat so a missing lock shows up.
const RACE_RUNS = 5

const roleOf = async (id: string) =>
  (await ownerPrisma.user.findUniqueOrThrow({ where: { id } })).role

const ownerCount = (orgId: string) =>
  ownerPrisma.user.count({ where: { orgId, role: 'OWNER' } })

const accessLines = (info: { mock: { calls: unknown[][] } }) =>
  info.mock.calls
    .map(([line]) => line)
    .filter(
      (line): line is Record<string, unknown> =>
        typeof line === 'object' &&
        line !== null &&
        'msg' in line &&
        line.msg === 'Member access changed'
    )

// vi.mocked only reads the mock's calls; send is never invoked unbound.
// oxlint-disable-next-line typescript/unbound-method
const cognitoSend = vi.mocked(cognitoClient.send)

const remove = (id: string, token: Token = 'test-token') =>
  call('DELETE', `/users/${id}`, token)

const deletedSubs = () =>
  cognitoSend.mock.calls.map(
    ([command]) => (command.input as { Username?: string }).Username
  )

const setRole = (id: string, role: Role, token: Token = 'test-token') =>
  call('PATCH', `/users/${id}/role`, token, { role })

describe('member fields', () => {
  it('GET /users/:id returns exactly id, name, email, role', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)

    const res = await call('GET', `/users/${analyst.id}`, 'test-token')

    expect(res.status).toBe(200)
    expect(Object.keys(await res.json()).sort()).toEqual(MEMBER_KEYS)
  })

  it('PUT /users/:id response has exactly id, name, email, role', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)

    const res = await call('PUT', `/users/${analyst.id}`, 'analyst-token', {
      name: 'Renamed'
    })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Object.keys(body).sort()).toEqual(MEMBER_KEYS)
    expect(body.name).toBe('Renamed')
  })

  it('PUT /users/:id with a role field returns 400 and leaves the stored role unchanged', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)

    const res = await call('PUT', `/users/${analyst.id}`, 'analyst-token', {
      name: 'Renamed',
      role: 'OWNER'
    })

    expect(res.status).toBe(400)
    expect(
      await ownerPrisma.user.findUnique({ where: { id: analyst.id } })
    ).toMatchObject({ role: 'ANALYST', name: analyst.name })
  })
})

describe('PATCH /users/:id/role', () => {
  it.each<Role>(['OWNER', 'ANALYST', 'REVIEWER'])(
    'an Owner sets an Analyst to %s and gets the member fields back',
    async (role) => {
      const { orgId } = await seedOwner()
      const analyst = await addAnalyst(orgId)

      const res = await setRole(analyst.id, role)

      expect(res.status).toBe(200)
      const body = await res.json()
      expect(Object.keys(body).sort()).toEqual(MEMBER_KEYS)
      expect(body.role).toBe(role)
      expect(await roleOf(analyst.id)).toBe(role)
    }
  )

  it.each<[Token, 'self' | 'owner' | 'colleague']>([
    ['analyst-token', 'self'],
    ['analyst-token', 'owner'],
    ['analyst-token', 'colleague'],
    ['reviewer-token', 'self'],
    ['reviewer-token', 'owner'],
    ['reviewer-token', 'colleague']
  ])('%s changing the role of %s gets 403', async (token, target) => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    const reviewer = await addReviewer(owner.orgId)
    const self = token === 'analyst-token' ? analyst : reviewer
    const colleague = token === 'analyst-token' ? reviewer : analyst
    const targets = { self, owner, colleague }
    const before = await roleOf(targets[target].id)

    const res = await setRole(targets[target].id, 'OWNER', token)

    expect(res.status).toBe(403)
    expect(await roleOf(targets[target].id)).toBe(before)
  })

  it("an Owner gets 404 for another firm's member and nothing changes", async () => {
    await seedOwner()
    const other = await seedOwner('other-token', 'Other Firm')

    const res = await setRole(other.id, 'ANALYST')

    expect(res.status).toBe(404)
    expect(await roleOf(other.id)).toBe('OWNER')
  })

  it('setting the current role returns 200 and writes nothing', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)

    const res = await setRole(analyst.id, 'ANALYST')

    expect(res.status).toBe(200)
    const after = await ownerPrisma.user.findUniqueOrThrow({
      where: { id: analyst.id }
    })
    expect(after.updatedAt).toEqual(analyst.updatedAt)
  })

  it('the only Owner demoting themselves gets 400 and stays Owner', async () => {
    const owner = await seedOwner()
    await addAnalyst(owner.orgId)

    const res = await setRole(owner.id, 'ANALYST')

    expect(res.status).toBe(400)
    expect((await res.json()).error.message).toContain(LAST_OWNER)
    expect(await roleOf(owner.id)).toBe('OWNER')
  })

  it('with two Owners, A demotes B, then A demoting themselves gets 400', async () => {
    const a = await seedOwner()
    const b = await addOwner(a.orgId)
    await addAnalyst(a.orgId)

    expect((await setRole(b.id, 'ANALYST')).status).toBe(200)
    const res = await setRole(a.id, 'REVIEWER')

    expect(res.status).toBe(400)
    expect((await res.json()).error.message).toContain(LAST_OWNER)
    expect(await ownerCount(a.orgId)).toBe(1)
  })

  it('two Owners demoting each other at once leave one Owner', async () => {
    for (let run = 0; run < RACE_RUNS; run++) {
      await ownerPrisma.organization.deleteMany()
      const a = await seedOwner()
      const b = await addOwner(a.orgId)

      const statuses = (
        await Promise.all([
          setRole(b.id, 'ANALYST', 'test-token'),
          setRole(a.id, 'ANALYST', 'other-token')
        ])
      ).map((res) => res.status)

      // The loser gets 400 if it raced inside the lock, 403 if it was already demoted.
      const [winner, loser] = statuses.sort((x, y) => x - y)
      expect(winner).toBe(200)
      expect([400, 403]).toContain(loser)
      expect(await ownerCount(a.orgId)).toBe(1)
    }
  })

  it('an Owner who demoted themselves gets 403 on their next role change', async () => {
    const a = await seedOwner()
    const b = await addOwner(a.orgId)

    expect((await setRole(a.id, 'ANALYST')).status).toBe(200)
    const res = await setRole(b.id, 'ANALYST')

    expect(res.status).toBe(403)
    expect(await roleOf(b.id)).toBe('OWNER')
  })

  it('writes one access-change line per request, without email or name', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    const info = vi.spyOn(logger, 'info')

    await setRole(analyst.id, 'REVIEWER')
    await setRole(owner.id, 'ANALYST')

    expect(accessLines(info)).toEqual([
      expect.objectContaining({
        action: 'role_change',
        actorMemberId: owner.id,
        targetMemberId: analyst.id,
        orgId: owner.orgId,
        oldRole: 'ANALYST',
        newRole: 'REVIEWER',
        outcome: 'SUCCESS',
        at: expect.any(String)
      }),
      expect.objectContaining({
        action: 'role_change',
        targetMemberId: owner.id,
        oldRole: 'OWNER',
        newRole: 'ANALYST',
        outcome: 'BAD_REQUEST'
      })
    ])
    const logged = JSON.stringify(accessLines(info))
    expect(logged).not.toContain('@example.com')
    expect(logged).not.toContain('Analyst User')
    expect(logged).not.toContain('Test User')
  })
})

describe('DELETE /users/:id', () => {
  it('an Owner removes an Analyst, who then has no firm permissions', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)

    const res = await remove(analyst.id)

    expect(res.status).toBe(200)
    expect(Object.keys(await res.json()).sort()).toEqual(MEMBER_KEYS)
    expect(
      await ownerPrisma.user.findUnique({ where: { id: analyst.id } })
    ).toBeNull()
    expect(deletedSubs()).toEqual([analyst.cognitoSub])
    expect((await call('GET', '/users', 'analyst-token')).status).toBe(403)
  })

  it.each<Token>(['analyst-token', 'reviewer-token'])(
    '%s removing another member gets 403 and nothing is deleted',
    async (token) => {
      const owner = await seedOwner()
      const analyst = await addAnalyst(owner.orgId)
      await addReviewer(owner.orgId)
      const target = token === 'analyst-token' ? owner : analyst

      const res = await remove(target.id, token)

      expect(res.status).toBe(403)
      expect(await ownerPrisma.user.count()).toBe(3)
      expect(cognitoSend).not.toHaveBeenCalled()
    }
  )

  it("an Owner removing another firm's member gets 404 and nothing is deleted", async () => {
    await seedOwner()
    const other = await seedOwner('other-token', 'Other Firm')

    const res = await remove(other.id)

    expect(res.status).toBe(404)
    expect(await ownerPrisma.user.count()).toBe(2)
    expect(cognitoSend).not.toHaveBeenCalled()
  })

  it('an Owner removing another Owner keeps the firm and its other members', async () => {
    const a = await seedOwner()
    const b = await addOwner(a.orgId)
    const analyst = await addAnalyst(a.orgId)

    const res = await remove(b.id)

    expect(res.status).toBe(200)
    expect(await ownerPrisma.organization.count()).toBe(1)
    const ids = (await ownerPrisma.user.findMany()).map(({ id }) => id)
    expect(ids.sort()).toEqual([a.id, analyst.id].sort())
    expect(deletedSubs()).toEqual([b.cognitoSub])
  })

  it('the only Owner removing themselves while others remain gets 400', async () => {
    const owner = await seedOwner()
    await addAnalyst(owner.orgId)

    const res = await remove(owner.id)

    expect(res.status).toBe(400)
    expect((await res.json()).error.message).toContain(LAST_OWNER)
    expect(await ownerPrisma.user.count()).toBe(2)
    expect(cognitoSend).not.toHaveBeenCalled()
  })

  it('with two Owners, A removes B, then A removing themselves gets 400', async () => {
    const a = await seedOwner()
    const b = await addOwner(a.orgId)
    await addAnalyst(a.orgId)

    expect((await remove(b.id)).status).toBe(200)
    const res = await remove(a.id)

    expect(res.status).toBe(400)
    expect(await ownerCount(a.orgId)).toBe(1)
  })

  it('two Owners removing each other at once leave one Owner', async () => {
    for (let run = 0; run < RACE_RUNS; run++) {
      await ownerPrisma.organization.deleteMany()
      const a = await seedOwner()
      const b = await addOwner(a.orgId)
      await addAnalyst(a.orgId)

      await Promise.all([
        remove(b.id, 'test-token'),
        remove(a.id, 'other-token')
      ])

      expect(await ownerCount(a.orgId)).toBe(1)
      expect(await ownerPrisma.organization.count()).toBe(1)
    }
  })

  it("the firm's only member deleting their account deletes the firm and the identity", async () => {
    const owner = await seedOwner()

    const res = await remove(owner.id)

    expect(res.status).toBe(200)
    expect(await ownerPrisma.organization.count()).toBe(0)
    expect(deletedSubs()).toEqual([owner.cognitoSub])
  })

  it('an Analyst can still delete their own account', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)

    const res = await remove(analyst.id, 'analyst-token')

    expect(res.status).toBe(200)
    expect(
      await ownerPrisma.user.findUnique({ where: { id: analyst.id } })
    ).toBeNull()
  })

  it('a failed Cognito delete returns the partial-removal error after the row is gone', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    cognitoSend.mockRejectedValueOnce(new Error('boom'))
    const info = vi.spyOn(logger, 'info')
    const error = vi.spyOn(logger, 'error')

    const res = await remove(analyst.id)

    expect(res.status).toBe(500)
    expect((await res.json()).error.message).toContain(
      'sign-in account could not be deleted'
    )
    expect(
      await ownerPrisma.user.findUnique({ where: { id: analyst.id } })
    ).toBeNull()
    expect(captureError).toHaveBeenCalledWith(expect.any(Error))
    expect(error).toHaveBeenCalledWith({
      msg: 'Identity delete failed',
      cognitoSub: analyst.cognitoSub
    })
    const reported = JSON.stringify([
      vi.mocked(captureError).mock.calls,
      error.mock.calls
    ])
    expect(reported).not.toContain('@example.com')
    expect(reported).not.toContain('Analyst User')
    expect(accessLines(info)).toEqual([
      expect.objectContaining({
        action: 'remove',
        targetMemberId: analyst.id,
        outcome: 'IDENTITY_DELETE_FAILED'
      })
    ])
  })

  it('a Cognito delete that never answers ends as a partial removal before the BFF gives up', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    cognitoSend.mockImplementationOnce(() => new Promise(() => {}))
    const info = vi.spyOn(logger, 'info')
    const started = Date.now()

    const res = await remove(analyst.id)

    expect(Date.now() - started).toBeLessThan(10_000)
    expect(res.status).toBe(500)
    expect((await res.json()).error.message).toContain(
      'sign-in account could not be deleted'
    )
    expect(accessLines(info)).toEqual([
      expect.objectContaining({ outcome: 'IDENTITY_DELETE_FAILED' })
    ])
  }, 15_000)

  it('writes one access-change line per removal, without email or name', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    const info = vi.spyOn(logger, 'info')

    await remove(analyst.id)

    expect(accessLines(info)).toEqual([
      expect.objectContaining({
        action: 'remove',
        actorMemberId: owner.id,
        targetMemberId: analyst.id,
        orgId: owner.orgId,
        oldRole: 'ANALYST',
        newRole: null,
        outcome: 'SUCCESS',
        at: expect.any(String)
      })
    ])
    const logged = JSON.stringify(accessLines(info))
    expect(logged).not.toContain('@example.com')
    expect(logged).not.toContain('Analyst User')
  })
})

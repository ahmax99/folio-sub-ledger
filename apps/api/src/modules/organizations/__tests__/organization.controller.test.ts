import { MEMBER_MESSAGES } from '@shared/config'
import { v7 as uuidv7 } from 'uuid'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { logger } from '@/config/logger.js'
import { organizationController } from '@/modules/organizations/organization.controller.js'
import { ownerPrisma } from '@/test/db.js'
import { accessLines, addMembership, seedOwner, send } from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

const setupOrganization = (body: unknown, token: Token = 'test-token') =>
  send(organizationController, 'POST', '/organizations', { token, body })

describe('organization controller', () => {
  afterEach(async () => {
    await ownerPrisma.$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS fail_user_insert ON users'
    )
    await ownerPrisma.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS fail_user_insert()'
    )
  })

  it('creates one organization and one OWNER user with that orgId', async () => {
    const res = await setupOrganization({ name: 'Acme CPA' })

    expect(res.status).toBe(200)
    const org = await res.json()
    expect(org).toMatchObject({ name: 'Acme CPA' })
    expect(await ownerPrisma.organization.count()).toBe(1)
    expect(await ownerPrisma.user.findMany()).toMatchObject([
      {
        orgId: org.id,
        role: 'OWNER',
        cognitoSub: 'test-sub',
        email: 'test@example.com',
        name: 'Test User'
      }
    ])
  })

  it('rolls back the organization when the user insert fails', async () => {
    await ownerPrisma.$executeRawUnsafe(`
      CREATE FUNCTION fail_user_insert() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'forced failure'; END;
      $$ LANGUAGE plpgsql`)
    await ownerPrisma.$executeRawUnsafe(`
      CREATE TRIGGER fail_user_insert BEFORE INSERT ON users
      FOR EACH ROW EXECUTE FUNCTION fail_user_insert()`)

    const res = await setupOrganization({ name: 'Acme CPA' })

    expect(res.status).toBeGreaterThanOrEqual(500)
    expect(await ownerPrisma.organization.count()).toBe(0)
    expect(await ownerPrisma.user.count()).toBe(0)
  })

  it('returns the same organization on a second call and creates no rows', async () => {
    const first = await (await setupOrganization({ name: 'Acme CPA' })).json()

    const res = await setupOrganization({ name: 'Another Name' })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(first)
    expect(await ownerPrisma.organization.count()).toBe(1)
    expect(await ownerPrisma.user.count()).toBe(1)
  })

  it('produces exactly one organization for two parallel calls', async () => {
    const [a, b] = await Promise.all([
      setupOrganization({ name: 'Acme CPA' }),
      setupOrganization({ name: 'Acme CPA' })
    ])

    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(await a.json()).toEqual(await b.json())
    expect(await ownerPrisma.organization.count()).toBe(1)
    expect(await ownerPrisma.user.count()).toBe(1)
  })

  it.each([
    ['without X-Org-Id', false],
    ['with X-Org-Id of one of them', true]
  ])(
    'a caller with several firms gets 409 %s and nothing is created',
    async (_case, withHeader) => {
      const a = await seedOwner('test-token', 'Firm A')
      const b = await seedOwner('other-token', 'Firm B')
      await addMembership(b.orgId, 'test-token', 'ANALYST')

      const res = await send(organizationController, 'POST', '/organizations', {
        token: 'test-token',
        body: { name: 'Third Firm' },
        orgId: withHeader ? a.orgId : undefined
      })

      expect(res.status).toBe(409)
      expect((await res.json()).error.message).toBe(
        MEMBER_MESSAGES.alreadySetUp
      )
      expect(await ownerPrisma.organization.count()).toBe(2)
      expect(await ownerPrisma.user.count()).toBe(3)
    }
  )

  it('ignores role, orgId, userId and cognitoSub in the body', async () => {
    const existing = await ownerPrisma.organization.create({
      data: { name: 'Victim Firm' }
    })

    const res = await setupOrganization({
      name: 'Acme CPA',
      role: 'ANALYST',
      orgId: existing.id,
      userId: existing.id,
      cognitoSub: 'someone-else'
    })

    expect(res.status).toBe(200)
    const user = await ownerPrisma.user.findFirstOrThrow()
    expect(user).toMatchObject({ role: 'OWNER', cognitoSub: 'test-sub' })
    expect(user.orgId).not.toBe(existing.id)
    expect(await ownerPrisma.organization.count()).toBe(2)
  })

  it('gives two identities two organizations even with the same firm name', async () => {
    const a = await (await setupOrganization({ name: 'Acme CPA' })).json()
    const b = await (
      await setupOrganization({ name: 'Acme CPA' }, 'other-token')
    ).json()

    expect(a.id).not.toBe(b.id)
    expect(await ownerPrisma.organization.count()).toBe(2)
    expect(await ownerPrisma.user.count({ where: { role: 'OWNER' } })).toBe(2)
  })

  it('returns 401 without a token', async () => {
    const res = await send(organizationController, 'POST', '/organizations', {
      body: { name: 'Acme CPA' }
    })

    expect(res.status).toBe(401)
    expect(await ownerPrisma.organization.count()).toBe(0)
  })

  it.each([
    ['empty', ''],
    ['whitespace-only', '   '],
    ['101 characters', 'a'.repeat(101)]
  ])('returns 400 with a name field error for a %s name', async (_, name) => {
    const res = await setupOrganization({ name })

    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error.fields).toHaveProperty('name')
    expect(await ownerPrisma.organization.count()).toBe(0)
  })

  it('writes one access-change entry for firm setup, with the new Owner as actor and target and without the email or firm name', async () => {
    const info = vi.spyOn(logger, 'info')

    await setupOrganization({ name: 'Acme CPA' })

    const org = await ownerPrisma.organization.findFirstOrThrow()
    const user = await ownerPrisma.user.findFirstOrThrow()
    const lines = accessLines(info)
    expect(lines).toEqual([
      expect.objectContaining({
        action: 'provision',
        actorMemberId: user.id,
        targetMemberId: user.id,
        orgId: org.id,
        oldRole: null,
        newRole: 'OWNER',
        outcome: 'SUCCESS',
        at: expect.any(String)
      })
    ])
    const logged = JSON.stringify(lines)
    expect(logged).not.toContain('test@example.com')
    expect(logged).not.toContain('Acme CPA')
  })

  it('writes no access-change entry when a second call returns the existing firm', async () => {
    await setupOrganization({ name: 'Acme CPA' })
    const info = vi.spyOn(logger, 'info')

    await setupOrganization({ name: 'Acme CPA' })

    expect(accessLines(info)).toHaveLength(0)
  })

  describe('GET /organizations', () => {
    it("returns each of the caller's firms with name and role, and no other firm", async () => {
      const a = await seedOwner('test-token', 'Zeta Books')
      const b = await seedOwner('other-token', 'Alder CPAs')
      await addMembership(b.orgId, 'test-token', 'REVIEWER')
      await seedOwner('analyst-token', 'Not Mine')

      const res = await send(organizationController, 'GET', '/organizations', {
        token: 'test-token'
      })

      expect(res.status).toBe(200)
      expect(res.headers.get('cache-control')).toBe('private, no-store')
      expect(await res.json()).toEqual([
        { id: b.orgId, name: 'Alder CPAs', role: 'REVIEWER' },
        { id: a.orgId, name: 'Zeta Books', role: 'OWNER' }
      ])
    })

    it('returns [] before setup', async () => {
      const res = await send(organizationController, 'GET', '/organizations', {
        token: 'test-token'
      })

      expect(res.status).toBe(200)
      expect(await res.json()).toEqual([])
    })
  })

  describe('POST /organizations/switch', () => {
    it('logs actor, from, to and time without email or name', async () => {
      const a = await seedOwner('test-token', 'Firm A')
      const b = await seedOwner('other-token', 'Firm B')
      const row = await addMembership(b.orgId, 'test-token', 'REVIEWER')
      const info = vi.spyOn(logger, 'info')

      const res = await send(
        organizationController,
        'POST',
        '/organizations/switch',
        {
          token: 'test-token',
          orgId: b.orgId,
          body: { fromOrgId: a.orgId }
        }
      )

      expect(res.status).toBe(204)
      const switches = info.mock.calls
        .map(([line]) => line as Record<string, unknown>)
        .filter((line) => line?.msg === 'Firm switched')
      expect(switches).toEqual([
        {
          msg: 'Firm switched',
          actor: 'test-sub',
          memberId: row.id,
          fromOrgId: a.orgId,
          toOrgId: b.orgId,
          at: expect.any(String)
        }
      ])
      expect(JSON.stringify(switches)).not.toMatch(/@|Test User/)
    })

    it('with a fromOrgId the caller is not in returns 404 and logs nothing', async () => {
      const b = await seedOwner('test-token', 'Firm B')
      const info = vi.spyOn(logger, 'info')

      const res = await send(
        organizationController,
        'POST',
        '/organizations/switch',
        {
          token: 'test-token',
          orgId: b.orgId,
          body: { fromOrgId: uuidv7() }
        }
      )

      expect(res.status).toBe(404)
      expect(
        info.mock.calls.filter(
          ([line]) => (line as { msg?: string })?.msg === 'Firm switched'
        )
      ).toEqual([])
    })
  })
})

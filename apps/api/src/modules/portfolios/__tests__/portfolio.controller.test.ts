import {
  type Portfolio,
  type PortfolioList,
  PORTFOLIO_MESSAGES
} from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { logger } from '@/config/logger.js'
import { captureError } from '@/error/utils/captureError.js'
import { portfolioController } from '@/modules/portfolios/portfolio.controller.js'
import { ownerPrisma } from '@/test/db.js'
import {
  addAnalyst,
  addMembership,
  addReviewer,
  infoLines,
  seedOwner,
  seedPortfolio,
  send
} from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

const composed = 'Café'
const decomposed = 'Café'

const call = (
  method: string,
  path: string,
  { token, body, orgId }: { token?: Token; body?: unknown; orgId?: string } = {}
) => send(portfolioController, method, path, { token, body, orgId })

const create = (body: unknown, token: Token = 'test-token', orgId?: string) =>
  call('POST', '/portfolios', { token, body, orgId })

const rename = (
  id: string,
  body: unknown,
  token: Token = 'test-token',
  orgId?: string
) => call('PATCH', `/portfolios/${id}`, { token, body, orgId })

const storedCreator = async (id: string) =>
  (await ownerPrisma.portfolio.findUniqueOrThrow({ where: { id } }))
    .createdByMemberId

const invalidNames = [
  ['empty', { name: '' }],
  ['whitespace-only', { name: '   ' }],
  ['121-character', { name: 'n'.repeat(121) }],
  ['missing', {}]
] as const

// A name may be a client's personal name: it must stay out of 409s, warn lines and Sentry.
const expectNameKeptOut = async (
  res: Response,
  name: string,
  warn: { mock: { calls: unknown[][] } }
) => {
  const text = await res.text()
  for (const leak of [name, name.trim(), 'duplicate key', 'lower_name_key'])
    expect(text).not.toContain(leak)
  const warned = JSON.stringify(warn.mock.calls)
  for (const leak of [name.trim(), 'duplicate key', 'lower_name_key'])
    expect(warned).not.toContain(leak)
  for (const [error] of vi.mocked(captureError).mock.calls)
    expect((error as { status: number }).status).toBeLessThan(500)

  return JSON.parse(text) as { error: { message: string } }
}

describe('POST /portfolios', () => {
  it("by an Owner returns 201 with id, trimmed name and createdAt, in the caller's firm", async () => {
    const { orgId } = await seedOwner()

    const res = await create({ name: '  Acme LLC  ' })

    expect(res.status).toBe(201)
    const body = (await res.json()) as Portfolio
    expect(body).toMatchObject({ name: 'Acme LLC' })
    expect(body.id).toEqual(expect.any(String))
    expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt)
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({ where: { id: body.id } })
    ).toMatchObject({ orgId, name: 'Acme LLC' })
  })

  it('by an Analyst returns 201', async () => {
    const { orgId } = await seedOwner()
    await addAnalyst(orgId)

    expect((await create({ name: 'Acme' }, 'analyst-token')).status).toBe(201)
  })

  it('stores the calling Owner or Analyst as the creator', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)

    const byOwner = (await (await create({ name: 'A' })).json()) as Portfolio
    const byAnalyst = (await (
      await create({ name: 'B' }, 'analyst-token')
    ).json()) as Portfolio

    expect(await storedCreator(byOwner.id)).toBe(owner.id)
    expect(await storedCreator(byAnalyst.id)).toBe(analyst.id)
  })

  it('ignores a creator in the body', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)

    const body = (await (
      await create({
        name: 'Acme',
        createdByMemberId: analyst.id,
        created_by_member_id: analyst.id
      })
    ).json()) as Portfolio

    expect(await storedCreator(body.id)).toBe(owner.id)
  })

  it('by a Reviewer returns 403 and writes no row', async () => {
    const { orgId } = await seedOwner()
    await addReviewer(orgId)

    const res = await create({ name: 'Acme' }, 'reviewer-token')

    expect(res.status).toBe(403)
    expect(await ownerPrisma.portfolio.count()).toBe(0)
  })

  it('without a session returns 401', async () => {
    await seedOwner()

    const res = await call('POST', '/portfolios', { body: { name: 'Acme' } })

    expect(res.status).toBe(401)
    expect(await ownerPrisma.portfolio.count()).toBe(0)
  })

  it.each(invalidNames)(
    'with a %s name returns 400 with fields.name',
    async (_label, body) => {
      await seedOwner()

      const res = await create(body)

      expect(res.status).toBe(400)
      const json = (await res.json()) as {
        error: { fields: Record<string, string> }
      }
      expect(Object.values(PORTFOLIO_MESSAGES)).toContain(
        json.error.fields.name
      )
      expect(await ownerPrisma.portfolio.count()).toBe(0)
    }
  )

  it("ignores id, orgId (another firm's) and createdAt in the body", async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    const id = crypto.randomUUID()

    const res = await create({
      name: 'Acme',
      id,
      orgId: other.orgId,
      createdAt: '2001-01-01T00:00:00.000Z'
    })

    expect(res.status).toBe(201)
    const body = (await res.json()) as Portfolio
    expect(body.id).not.toBe(id)
    expect(body.createdAt).not.toBe('2001-01-01T00:00:00.000Z')
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({ where: { id: body.id } })
    ).toMatchObject({ orgId })
    expect(
      await ownerPrisma.portfolio.count({ where: { orgId: other.orgId } })
    ).toBe(0)
  })

  it.each([
    ['in another case', 'Acme', ' acme '],
    ['in another Unicode form', composed, decomposed]
  ])(
    'with a name the firm already has %s returns 409 with the fixed message',
    async (_label, existing, submitted) => {
      const { orgId } = await seedOwner()
      await seedPortfolio(orgId, existing)
      const warn = vi.spyOn(logger, 'warn')

      const res = await create({ name: submitted })

      expect(res.status).toBe(409)
      const body = await expectNameKeptOut(res, submitted, warn)
      expect(body.error.message).toBe(PORTFOLIO_MESSAGES.nameTaken)
      expect(await ownerPrisma.portfolio.count()).toBe(1)
    }
  )

  it('for two concurrent requests with the same name gives one 201 and one 409', async () => {
    await seedOwner()
    const warn = vi.spyOn(logger, 'warn')

    const responses = await Promise.all([
      create({ name: 'Acme' }),
      create({ name: 'ACME' })
    ])

    expect(responses.map((res) => res.status).sort((a, b) => a - b)).toEqual([
      201, 409
    ])
    const loser = responses.find((res) => res.status === 409)!
    await expectNameKeptOut(loser, 'ACME', warn)
    expect(await ownerPrisma.portfolio.count()).toBe(1)
  })

  it('with a name another firm uses returns 201', async () => {
    await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    await seedPortfolio(other.orgId, 'Acme')

    expect((await create({ name: 'Acme' })).status).toBe(201)
  })

  it('writes one "Portfolio created" audit line with ids only', async () => {
    const owner = await seedOwner()
    const info = vi.spyOn(logger, 'info')

    const body = (await (
      await create({ name: 'Jane Doe' })
    ).json()) as Portfolio

    const lines = infoLines(info, 'Portfolio created')
    expect(lines).toEqual([
      {
        msg: 'Portfolio created',
        action: 'create',
        actor: owner.id,
        orgId: owner.orgId,
        portfolioId: body.id,
        at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/)
      }
    ])
    const logged = JSON.stringify(info.mock.calls)
    for (const leak of ['Jane Doe', owner.email, owner.name])
      expect(logged).not.toContain(leak)
  })

  it('writes no audit line when the create fails', async () => {
    const { orgId } = await seedOwner()
    await addReviewer(orgId)
    await seedPortfolio(orgId, 'Acme')
    const info = vi.spyOn(logger, 'info')

    await create({ name: '' })
    await create({ name: 'Other' }, 'reviewer-token')
    await create({ name: 'acme' })

    expect(infoLines(info, 'Portfolio created')).toEqual([])
  })
})

describe('GET /portfolios', () => {
  it("returns only the active firm's portfolios with id, name, createdAt and updatedAt", async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    const mine = await seedPortfolio(orgId, 'Acme')
    await seedPortfolio(other.orgId, 'Other Client')

    const res = await call('GET', '/portfolios', { token: 'test-token' })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([
      {
        id: mine.id,
        name: 'Acme',
        createdAt: mine.createdAt.toISOString(),
        updatedAt: mine.updatedAt.toISOString()
      }
    ])
  })

  it('sorts by name case-insensitively', async () => {
    const { orgId } = await seedOwner()
    for (const name of ['beta', 'Alpha', 'alpha 2', 'Gamma'])
      await seedPortfolio(orgId, name)

    const res = await call('GET', '/portfolios', { token: 'test-token' })

    expect(((await res.json()) as PortfolioList).map((p) => p.name)).toEqual([
      'Alpha',
      'alpha 2',
      'beta',
      'Gamma'
    ])
  })

  it('shows a user in two firms only the firm named by X-Org-Id', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    await addMembership(b.orgId, 'test-token', 'ANALYST')
    await seedPortfolio(a.orgId, 'Client of A')
    await seedPortfolio(b.orgId, 'Client of B')

    const names = async (orgId: string) =>
      (
        (await (
          await call('GET', '/portfolios', { token: 'test-token', orgId })
        ).json()) as PortfolioList
      ).map((p) => p.name)

    expect(await names(a.orgId)).toEqual(['Client of A'])
    expect(await names(b.orgId)).toEqual(['Client of B'])
  })

  it('returns 403 to a Reviewer', async () => {
    const { orgId } = await seedOwner()
    await addReviewer(orgId)
    await seedPortfolio(orgId, 'Acme')

    const res = await call('GET', '/portfolios', { token: 'reviewer-token' })

    expect(res.status).toBe(403)
  })
})

describe('GET /portfolios/:id', () => {
  it('returns the portfolio', async () => {
    const { orgId } = await seedOwner()
    const portfolio = await seedPortfolio(orgId, 'Acme')

    const res = await call('GET', `/portfolios/${portfolio.id}`, {
      token: 'test-token'
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      id: portfolio.id,
      name: 'Acme',
      createdAt: portfolio.createdAt.toISOString(),
      updatedAt: portfolio.updatedAt.toISOString()
    })
  })

  it("returns the same 404 for another firm's portfolio as for an unknown id", async () => {
    await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    const theirs = await seedPortfolio(other.orgId, 'Acme')

    const foreign = await call('GET', `/portfolios/${theirs.id}`, {
      token: 'test-token'
    })
    const unknown = await call('GET', `/portfolios/${crypto.randomUUID()}`, {
      token: 'test-token'
    })

    expect(foreign.status).toBe(404)
    expect(unknown.status).toBe(404)
    expect((await foreign.json()).error).toEqual((await unknown.json()).error)
  })

  it('returns 400 for a malformed id', async () => {
    await seedOwner()

    const res = await call('GET', '/portfolios/not-a-uuid', {
      token: 'test-token'
    })

    expect(res.status).toBe(400)
  })

  it('returns a Reviewer the same 404 as an unknown id', async () => {
    const { orgId } = await seedOwner()
    await addReviewer(orgId)
    const portfolio = await seedPortfolio(orgId, 'Acme')

    const existing = await call('GET', `/portfolios/${portfolio.id}`, {
      token: 'reviewer-token'
    })
    const unknown = await call('GET', `/portfolios/${crypto.randomUUID()}`, {
      token: 'test-token'
    })

    expect(existing.status).toBe(404)
    expect((await existing.json()).error).toEqual((await unknown.json()).error)
  })
})

describe('portfolio responses', () => {
  it.each([
    ['with a creator', true],
    ['with no creator', false]
  ])(
    'for a portfolio %s have exactly id, name, createdAt and updatedAt',
    async (_label, hasCreator) => {
      const { id: memberId, orgId } = await seedOwner()
      const { id } = await seedPortfolio(
        orgId,
        'Acme',
        hasCreator ? memberId : undefined
      )
      const token = 'test-token'

      const [listed] = (await (
        await call('GET', '/portfolios', { token })
      ).json()) as PortfolioList
      const bodies = [
        listed,
        await (await call('GET', `/portfolios/${id}`, { token })).json(),
        await (await rename(id, { name: 'Acme 2' })).json(),
        await (await create({ name: 'Other' })).json()
      ]

      for (const body of bodies)
        expect(Object.keys(body as Portfolio).sort()).toEqual([
          'createdAt',
          'id',
          'name',
          'updatedAt'
        ])
    }
  )
})

describe('PATCH /portfolios/:id', () => {
  it('renames "Acme LLC" to "Acme Holdings LLC", keeping id, createdAt and firm', async () => {
    const { orgId } = await seedOwner()
    const portfolio = await seedPortfolio(orgId, 'Acme LLC')

    const res = await rename(portfolio.id, { name: 'Acme Holdings LLC' })

    expect(res.status).toBe(200)
    const body = (await res.json()) as Portfolio
    expect(body).toMatchObject({
      id: portfolio.id,
      name: 'Acme Holdings LLC',
      createdAt: portfolio.createdAt.toISOString()
    })
    expect(new Date(body.updatedAt).getTime()).toBeGreaterThan(
      portfolio.createdAt.getTime()
    )
    const read = await call('GET', `/portfolios/${portfolio.id}`, {
      token: 'test-token'
    })
    expect(await read.json()).toEqual(body)
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toMatchObject({ orgId, name: 'Acme Holdings LLC' })
  })

  it('by another member keeps the creator', async () => {
    const owner = await seedOwner()
    await addAnalyst(owner.orgId)
    const portfolio = await seedPortfolio(owner.orgId, 'Acme', owner.id)

    await rename(portfolio.id, { name: 'Acme 2' }, 'analyst-token')

    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toMatchObject({ name: 'Acme 2', createdByMemberId: owner.id })
  })

  it('by an Analyst succeeds', async () => {
    const { orgId } = await seedOwner()
    await addAnalyst(orgId)
    const portfolio = await seedPortfolio(orgId, 'Acme')

    const res = await rename(portfolio.id, { name: 'Acme 2' }, 'analyst-token')

    expect(res.status).toBe(200)
  })

  it.each(invalidNames)(
    'with a %s name returns 400 with fields.name',
    async (_label, body) => {
      const { orgId } = await seedOwner()
      const portfolio = await seedPortfolio(orgId, 'Acme')

      const res = await rename(portfolio.id, body)

      expect(res.status).toBe(400)
      const json = (await res.json()) as {
        error: { fields: Record<string, string> }
      }
      expect(Object.values(PORTFOLIO_MESSAGES)).toContain(
        json.error.fields.name
      )
    }
  )

  it('ignores id, orgId and createdAt in the body', async () => {
    const { orgId } = await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    const portfolio = await seedPortfolio(orgId, 'Acme')

    const res = await rename(portfolio.id, {
      name: 'Acme 2',
      id: crypto.randomUUID(),
      orgId: other.orgId,
      createdAt: '2001-01-01T00:00:00.000Z'
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      id: portfolio.id,
      createdAt: portfolio.createdAt.toISOString()
    })
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toMatchObject({ orgId, createdAt: portfolio.createdAt })
  })

  it.each([
    ['in another case', 'Beta', 'BETA'],
    ['in another Unicode form', composed, decomposed]
  ])(
    'to a name another portfolio holds %s returns 409 with the fixed message',
    async (_label, existing, submitted) => {
      const { orgId } = await seedOwner()
      await seedPortfolio(orgId, existing)
      const portfolio = await seedPortfolio(orgId, 'Acme')
      const warn = vi.spyOn(logger, 'warn')

      const res = await rename(portfolio.id, { name: submitted })

      expect(res.status).toBe(409)
      const body = await expectNameKeptOut(res, submitted, warn)
      expect(body.error.message).toBe(PORTFOLIO_MESSAGES.nameTaken)
      expect(
        await ownerPrisma.portfolio.findUniqueOrThrow({
          where: { id: portfolio.id }
        })
      ).toMatchObject({ name: 'Acme' })
    }
  )

  it('to its own name in another case returns 200 and stores the new case', async () => {
    const { orgId } = await seedOwner()
    const portfolio = await seedPortfolio(orgId, 'acme llc')

    const res = await rename(portfolio.id, { name: 'Acme LLC' })

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ name: 'Acme LLC' })
  })

  it("returns the same 404 for another firm's portfolio as for an unknown id, and changes nothing", async () => {
    await seedOwner('test-token', 'Firm A')
    const other = await seedOwner('other-token', 'Firm B')
    const theirs = await seedPortfolio(other.orgId, 'Acme')

    const foreign = await rename(theirs.id, { name: 'Taken Over' })
    const unknown = await rename(crypto.randomUUID(), { name: 'Taken Over' })

    expect(foreign.status).toBe(404)
    expect(unknown.status).toBe(404)
    expect((await foreign.json()).error).toEqual((await unknown.json()).error)
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: theirs.id }
      })
    ).toMatchObject({ name: 'Acme', updatedAt: theirs.updatedAt })
  })

  it('returns 400 for a malformed id', async () => {
    await seedOwner()

    expect((await rename('not-a-uuid', { name: 'Acme' })).status).toBe(400)
  })

  it('by a Reviewer returns 403 and changes nothing', async () => {
    const { orgId } = await seedOwner()
    await addReviewer(orgId)
    const portfolio = await seedPortfolio(orgId, 'Acme')

    const res = await rename(portfolio.id, { name: 'Other' }, 'reviewer-token')

    expect(res.status).toBe(403)
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toMatchObject({ name: 'Acme', updatedAt: portfolio.updatedAt })
  })

  it('writes one "Portfolio renamed" line with names only in oldName and newName', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Jane Doe')
    const info = vi.spyOn(logger, 'info')

    await rename(portfolio.id, { name: 'Jane Smith' })

    const lines = infoLines(info, 'Portfolio renamed')
    expect(lines).toEqual([
      {
        msg: 'Portfolio renamed',
        action: 'rename',
        actor: owner.id,
        orgId: owner.orgId,
        portfolioId: portfolio.id,
        oldName: 'Jane Doe',
        newName: 'Jane Smith',
        at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/)
      }
    ])
    const logged = JSON.stringify(info.mock.calls)
    for (const leak of [owner.email, owner.name])
      expect(logged).not.toContain(leak)
  })

  it('logs a case-only rename and not a rename to the identical name', async () => {
    const { orgId } = await seedOwner()
    const portfolio = await seedPortfolio(orgId, 'acme')
    const info = vi.spyOn(logger, 'info')

    await rename(portfolio.id, { name: 'acme' })
    expect(infoLines(info, 'Portfolio renamed')).toEqual([])

    await rename(portfolio.id, { name: 'Acme' })
    expect(infoLines(info, 'Portfolio renamed')).toEqual([
      expect.objectContaining({ oldName: 'acme', newName: 'Acme' })
    ])
  })

  it('writes no audit line when the rename fails', async () => {
    const { orgId } = await seedOwner()
    await addReviewer(orgId)
    await seedPortfolio(orgId, 'Taken')
    const portfolio = await seedPortfolio(orgId, 'Acme')
    const info = vi.spyOn(logger, 'info')

    await rename(portfolio.id, { name: '' })
    await rename(portfolio.id, { name: 'Other' }, 'reviewer-token')
    await rename(crypto.randomUUID(), { name: 'Other' })
    await rename(portfolio.id, { name: 'taken' })

    expect(infoLines(info, 'Portfolio renamed')).toEqual([])
  })
})

import { inspect } from 'node:util'

import type { Prisma } from '@shared/neon'
import { describe, expect, it, vi } from 'vite-plus/test'

import { logger } from '@/config/logger.js'
import { captureError } from '@/error/utils/captureError.js'
import { portfolioController } from '@/modules/portfolios/portfolio.controller.js'
import { ownerPrisma } from '@/test/db.js'
import {
  addAnalyst,
  addReviewer,
  seedOwner,
  seedPortfolio,
  send
} from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

const rename = (
  id: string,
  body: unknown,
  token: Token = 'test-token',
  orgId?: string
) =>
  send(portfolioController, 'PATCH', `/portfolios/${id}`, {
    token,
    body,
    orgId
  })

const records = () =>
  ownerPrisma.portfolioRename.findMany({
    orderBy: [{ renamedAt: 'asc' }, { seq: 'asc' }]
  })

// Holds the given lock in an owner transaction until `act` resolves, then commits.
const whileLocked = <T>(
  lock: (tx: Prisma.TransactionClient) => Promise<unknown>,
  act: (tx: Prisma.TransactionClient) => Promise<T>
) =>
  ownerPrisma.$transaction(
    async (tx) => {
      await lock(tx)

      return act(tx)
    },
    { timeout: 15_000 }
  )

const waitForLockWaiters = (count: number) =>
  vi.waitFor(
    async () => {
      const [row] = await ownerPrisma.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`
      expect(row?.waiting).toBeGreaterThanOrEqual(count)
    },
    { timeout: 5000, interval: 20 }
  )

// Makes the record insert fail with both names in the database error message.
const withFailingRecordInsert = async <T>(act: () => Promise<T>) => {
  await ownerPrisma.$executeRawUnsafe(`
    CREATE FUNCTION refuse_rename() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'refused % -> %', NEW.old_name, NEW.new_name; END $$`)
  await ownerPrisma.$executeRawUnsafe(
    'CREATE TRIGGER refuse_rename BEFORE INSERT ON portfolio_renames FOR EACH ROW EXECUTE FUNCTION refuse_rename()'
  )
  try {
    return await act()
  } finally {
    await ownerPrisma.$executeRawUnsafe(
      'DROP TRIGGER refuse_rename ON portfolio_renames'
    )
    await ownerPrisma.$executeRawUnsafe('DROP FUNCTION refuse_rename()')
  }
}

describe('rename records', () => {
  it("an Owner's rename stores one record with firm, portfolio, member, old and new name, and a time", async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Acme LLC')

    expect(
      (await rename(portfolio.id, { name: 'Acme Holdings LLC' })).status
    ).toBe(200)

    expect(await records()).toEqual([
      {
        id: expect.any(String),
        orgId: owner.orgId,
        portfolioId: portfolio.id,
        memberId: owner.id,
        oldName: 'Acme LLC',
        newName: 'Acme Holdings LLC',
        renamedAt: expect.any(Date),
        seq: expect.any(BigInt)
      }
    ])
  })

  it("an Analyst's rename stores the Analyst as the member", async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')

    expect(
      (await rename(portfolio.id, { name: 'Beta' }, 'analyst-token')).status
    ).toBe(200)

    expect(await records()).toEqual([
      expect.objectContaining({ memberId: analyst.id })
    ])
  })

  it('a case-only rename stores a record', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'acme')

    await rename(portfolio.id, { name: 'Acme' })

    expect(await records()).toEqual([
      expect.objectContaining({ oldName: 'acme', newName: 'Acme' })
    ])
  })

  it.each([
    ['the identical name', 'Acme', 'Acme'],
    ['a padded name', 'Acme', '  Acme '],
    ['the decomposed form of a composed name', 'Café', 'Café']
  ])('a rename to %s stores no record', async (_label, stored, sent) => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, stored)

    expect((await rename(portfolio.id, { name: sent })).status).toBe(200)

    expect(await records()).toEqual([])
  })

  it.each([
    [
      '400 for an empty name',
      400,
      async () => {
        const owner = await seedOwner()
        const p = await seedPortfolio(owner.orgId, 'Acme')

        return rename(p.id, { name: '' })
      }
    ],
    [
      '403 for a Reviewer',
      403,
      async () => {
        const owner = await seedOwner()
        await addReviewer(owner.orgId)
        const p = await seedPortfolio(owner.orgId, 'Acme')

        return rename(p.id, { name: 'Beta' }, 'reviewer-token')
      }
    ],
    [
      '404 for an unknown id',
      404,
      async () => {
        await seedOwner()

        return rename('01900000-0000-7000-8000-000000000000', { name: 'Beta' })
      }
    ],
    [
      "404 for another firm's portfolio",
      404,
      async () => {
        await seedOwner('test-token', 'Firm A')
        const b = await seedOwner('other-token', 'Firm B')
        const p = await seedPortfolio(b.orgId, 'Acme')

        return rename(p.id, { name: 'Beta' })
      }
    ],
    [
      '409 for a taken name',
      409,
      async () => {
        const owner = await seedOwner()
        await seedPortfolio(owner.orgId, 'Beta')
        const p = await seedPortfolio(owner.orgId, 'Acme')

        return rename(p.id, { name: 'beta' })
      }
    ]
  ])('a refused rename (%s) stores no record', async (_label, status, act) => {
    expect((await act()).status).toBe(status)

    expect(await records()).toEqual([])
  })

  it('when the record cannot be saved, the rename fails and the portfolio keeps its name', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')

    const res = await withFailingRecordInsert(() =>
      rename(portfolio.id, { name: 'Beta' })
    )

    expect(res.status).toBe(500)
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toEqual(portfolio)
    expect(await records()).toEqual([])
  })

  it('with the record failing, neither name appears in the response, the log lines or the Sentry capture', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Jane Doe')
    const spies = [
      vi.spyOn(logger, 'info'),
      vi.spyOn(logger, 'warn'),
      vi.spyOn(logger, 'error')
    ]

    const res = await withFailingRecordInsert(() =>
      rename(portfolio.id, { name: 'Jane Smith' })
    )

    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('Jane')
    for (const spy of spies)
      expect(JSON.stringify(spy.mock.calls)).not.toContain('Jane')
    const captured = vi.mocked(captureError).mock.calls
    expect(captured.length).toBeGreaterThan(0)
    for (const [error] of captured) {
      const shown = inspect(error, { depth: null })
      expect(shown).not.toContain('Jane')
      expect(shown).toContain('P20')
    }
  })

  it('ignores member id, old name, time and seq in the body', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    const other = await seedOwner('other-token', 'Firm B')
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')

    const res = await rename(portfolio.id, {
      name: 'Beta',
      memberId: analyst.id,
      oldName: 'Forged',
      renamedAt: '2000-01-01T00:00:00.000Z',
      seq: 1,
      orgId: other.orgId
    })

    expect(res.status).toBe(200)
    const [record] = await records()
    expect(record).toMatchObject({
      orgId: owner.orgId,
      memberId: owner.id,
      oldName: 'Acme',
      newName: 'Beta'
    })
    expect(record?.renamedAt.getFullYear()).toBeGreaterThan(2000)
  })
})

describe('concurrent renames', { timeout: 20_000 }, () => {
  const lockPortfolio = (id: string) => (tx: Prisma.TransactionClient) =>
    tx.$executeRaw`SELECT 1 FROM portfolios WHERE id = ${id}::uuid FOR UPDATE`

  it('two concurrent renames form a chain', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'A')

    const { responses, released } = await whileLocked(
      lockPortfolio(portfolio.id),
      async (tx) => {
        const pending = [
          rename(portfolio.id, { name: 'B' }),
          rename(portfolio.id, { name: 'C' })
        ]
        await waitForLockWaiters(2)
        const [row] = await tx.$queryRaw<
          { now: Date }[]
        >`SELECT clock_timestamp() AS now`

        return { responses: pending, released: row?.now ?? new Date(0) }
      }
    )

    expect((await Promise.all(responses)).map((r) => r.status)).toEqual([
      200, 200
    ])
    const [first, second] = await records()
    const stored = await ownerPrisma.portfolio.findUniqueOrThrow({
      where: { id: portfolio.id }
    })
    expect(first?.oldName).toBe('A')
    expect(second?.oldName).toBe(first?.newName)
    expect(second?.newName).toBe(stored.name)
    for (const record of [first, second])
      expect(record?.renamedAt.getTime()).toBeGreaterThanOrEqual(
        released.getTime()
      )
  })

  it('two concurrent identical renames store one record, and the second is unchanged', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'A')

    const responses = await whileLocked(
      lockPortfolio(portfolio.id),
      async () => {
        const pending = [
          rename(portfolio.id, { name: 'B' }),
          rename(portfolio.id, { name: 'B' })
        ]
        await waitForLockWaiters(2)

        return pending
      }
    )

    expect((await Promise.all(responses)).map((r) => r.status)).toEqual([
      200, 200
    ])
    expect(await records()).toHaveLength(1)
  })

  it('a rename racing a member removal does not deadlock', async () => {
    const owner = await seedOwner()
    const analyst = await addAnalyst(owner.orgId)
    const portfolio = await seedPortfolio(owner.orgId, 'Acme', analyst.id)

    const pending = await whileLocked(
      (tx) =>
        tx.$executeRaw`SELECT 1 FROM organizations WHERE id = ${owner.orgId}::uuid FOR UPDATE`,
      async (tx) => {
        const response = rename(portfolio.id, { name: 'Beta' }, 'analyst-token')
        await waitForLockWaiters(1)
        await tx.user.delete({ where: { id: analyst.id } })

        // Wrapped: returning the bare promise would make the transaction wait on the rename it blocks.
        return { response }
      }
    )

    expect((await pending.response).status).toBe(500)
    // The foreign key refuses the gone member (P2003); a deadlock would also give 500, as P2034.
    const causes = vi
      .mocked(captureError)
      .mock.calls.map(([error]) => inspect(error, { depth: null }))
    expect(causes.join('\n')).toContain('record not saved: P2003')
    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toMatchObject({ name: 'Acme', createdByMemberId: null })
    expect(await records()).toEqual([])
  })
})

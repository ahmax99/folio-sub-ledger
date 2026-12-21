import { describe, expect, it } from 'vite-plus/test'

import { ownerPrisma } from '@/test/db.js'
import {
  addAnalyst,
  seedOwner,
  seedPortfolio,
  seedPortfolioRename
} from '@/test/fixtures.js'

describe('portfolios table', () => {
  it('rejects a second portfolio whose name differs only in case in the same firm', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.portfolio.create({ data: { orgId, name: 'Acme' } })

    await expect(
      ownerPrisma.portfolio.create({ data: { orgId, name: 'ACME' } })
    ).rejects.toThrow()
  })

  it('allows the same name in another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    await ownerPrisma.portfolio.create({
      data: { orgId: a.orgId, name: 'Acme' }
    })

    await expect(
      ownerPrisma.portfolio.create({ data: { orgId: b.orgId, name: 'Acme' } })
    ).resolves.toBeDefined()
  })

  it('deletes a firm portfolios when the firm is deleted', async () => {
    const { orgId } = await seedOwner()
    await ownerPrisma.portfolio.create({ data: { orgId, name: 'Acme' } })

    await ownerPrisma.organization.delete({ where: { id: orgId } })

    expect(await ownerPrisma.portfolio.count()).toBe(0)
  })

  it('rejects a creator from another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')

    await expect(seedPortfolio(a.orgId, 'Acme', b.id)).rejects.toThrow(
      /foreign key/i
    )
  })

  it('accepts a portfolio with no creator', async () => {
    const { orgId } = await seedOwner()

    expect(await seedPortfolio(orgId, 'Acme')).toMatchObject({
      createdByMemberId: null
    })
  })

  it('nulls only created_by_member_id when the creator is deleted', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)
    const portfolio = await seedPortfolio(orgId, 'Acme', analyst.id)

    await ownerPrisma.user.delete({ where: { id: analyst.id } })

    expect(
      await ownerPrisma.portfolio.findUniqueOrThrow({
        where: { id: portfolio.id }
      })
    ).toEqual({ ...portfolio, createdByMemberId: null })
  })

  it('deletes portfolios that have a creator when the firm is deleted', async () => {
    const owner = await seedOwner()
    await seedPortfolio(owner.orgId, 'Acme', owner.id)

    await ownerPrisma.organization.delete({ where: { id: owner.orgId } })

    expect(await ownerPrisma.portfolio.count()).toBe(0)
  })

  it('keys nothing on name: no foreign key uses it and its only index is the per-firm uniqueness index', async () => {
    const foreignKeys = await ownerPrisma.$queryRaw<{ columns: string[] }[]>`
      SELECT array(
        SELECT a.attname::text FROM pg_attribute a
        WHERE a.attrelid = c.confrelid AND a.attnum = ANY (c.confkey)
      ) AS columns
      FROM pg_constraint c
      WHERE c.contype = 'f' AND c.confrelid = 'portfolios'::regclass`
    const nameIndexes = await ownerPrisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'portfolios' AND indexdef ILIKE '%name%'`

    for (const { columns } of foreignKeys) expect(columns).not.toContain('name')
    expect(nameIndexes).toEqual([
      { indexname: 'portfolios_org_id_lower_name_key' }
    ])
  })

  it('leads every index except the primary key with org_id', async () => {
    const indexes = await ownerPrisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`SELECT indexname, indexdef FROM pg_indexes
      WHERE tablename = 'portfolios' AND indexname <> 'portfolios_pkey'`

    expect(indexes.length).toBeGreaterThan(0)
    for (const { indexdef } of indexes) expect(indexdef).toMatch(/\(org_id,/)
  })
})

describe('portfolio_renames table', () => {
  it('rejects a record whose portfolio belongs to another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const portfolio = await seedPortfolio(b.orgId, 'Acme')

    await expect(
      seedPortfolioRename(a.orgId, portfolio.id, a.id)
    ).rejects.toThrow(/foreign key/i)
  })

  it('rejects a record whose member belongs to another firm', async () => {
    const a = await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const portfolio = await seedPortfolio(a.orgId, 'Acme')

    await expect(
      seedPortfolioRename(a.orgId, portfolio.id, b.id)
    ).rejects.toThrow(/foreign key/i)
  })

  it('deleting the member nulls only member_id and keeps org, portfolio, names and time', async () => {
    const { orgId } = await seedOwner()
    const analyst = await addAnalyst(orgId)
    const portfolio = await seedPortfolio(orgId, 'Acme')
    const record = await seedPortfolioRename(orgId, portfolio.id, analyst.id)

    await ownerPrisma.user.delete({ where: { id: analyst.id } })

    expect(
      await ownerPrisma.portfolioRename.findUniqueOrThrow({
        where: { id: record.id }
      })
    ).toEqual({ ...record, memberId: null })
  })

  it('deleting the firm deletes its records', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')
    await seedPortfolioRename(owner.orgId, portfolio.id, owner.id)

    await ownerPrisma.organization.delete({ where: { id: owner.orgId } })

    expect(await ownerPrisma.portfolioRename.count()).toBe(0)
  })

  it('leads every index except the primary key with org_id', async () => {
    const indexes = await ownerPrisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`SELECT indexname, indexdef FROM pg_indexes
      WHERE tablename = 'portfolio_renames' AND indexname <> 'portfolio_renames_pkey'`

    expect(indexes.length).toBeGreaterThan(0)
    for (const { indexdef } of indexes) expect(indexdef).toMatch(/\(org_id,/)
  })

  it('renamed_at defaults to the database clock in UTC', async () => {
    const owner = await seedOwner()
    const portfolio = await seedPortfolio(owner.orgId, 'Acme')

    const { renamedAt } = await seedPortfolioRename(
      owner.orgId,
      portfolio.id,
      owner.id
    )
    const [row] = await ownerPrisma.$queryRaw<
      { now: Date }[]
    >`SELECT clock_timestamp() AS now`

    expect(row).toBeDefined()
    expect(
      Math.abs((row?.now.getTime() ?? 0) - renamedAt.getTime())
    ).toBeLessThan(5000)
  })
})

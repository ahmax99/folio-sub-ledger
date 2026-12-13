import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it } from 'vite-plus/test'

import { organizationDb } from '@/modules/organizations/organization.db.js'
import { captureEmf } from '@/test/emf.js'
import { seedOwner } from '@/test/fixtures.js'

const DURATION = 'db.client.operation.duration'

const operations = () =>
  captureEmf()
    .lines()
    .filter((line) => line['db.operation.name'] !== 'transaction')

const transactions = () =>
  captureEmf()
    .lines()
    .filter((line) => line['db.operation.name'] === 'transaction')

describe('organizationDb timing', () => {
  it('records a model operation with its model and operation name', async () => {
    const { orgId } = await seedOwner()

    const result = await organizationDb({ orgId }).run((tx) =>
      tx.user.findUnique({
        where: { orgId_cognitoSub: { orgId, cognitoSub: 'test-sub' } }
      })
    )

    expect(result.isOk()).toBe(true)
    const [line] = operations()
    expect(line?.['db.operation.name']).toBe('findUnique')
    expect(line?.['db.collection.name']).toBe('User')
    expect(line?.[DURATION]).toBeGreaterThanOrEqual(0)
  })

  it('records one transaction line that covers the whole call', async () => {
    const { orgId } = await seedOwner()

    await organizationDb({ orgId }).run(async (tx) => {
      await tx.user.findMany()
      await tx.user.count()
    })

    expect(transactions()).toHaveLength(1)
    const [transaction] = transactions()
    const slowestQuery = Math.max(
      ...operations().map((line) => line[DURATION] ?? 0)
    )
    expect(transaction?.[DURATION]).toBeGreaterThanOrEqual(slowestQuery)
  })

  it('times every query inside the interactive transaction client', async () => {
    const { orgId } = await seedOwner()

    await organizationDb({ orgId }).run(async (tx) => {
      await tx.user.findMany()
      await tx.user.count()
      await tx.organization.findUnique({ where: { id: orgId } })
    })

    expect(
      operations().map((line) => [
        line['db.collection.name'],
        line['db.operation.name']
      ])
    ).toEqual([
      ['User', 'findMany'],
      ['User', 'count'],
      ['Organization', 'findUnique']
    ])
  })

  it('still records a failed query and the transaction around it', async () => {
    const { orgId } = await seedOwner()

    const result = await organizationDb({ orgId }).run((tx) =>
      tx.user.findUniqueOrThrow({ where: { id: uuidv7() } })
    )

    expect(result.isErr()).toBe(true)
    expect(operations()).toHaveLength(1)
    expect(transactions()).toHaveLength(1)
  })

  it('puts no SQL, session setting, bind value or caller id in any line', async () => {
    const { orgId } = await seedOwner()

    await organizationDb({ orgId }).run((tx) =>
      tx.user.findUnique({
        where: { orgId_cognitoSub: { orgId, cognitoSub: 'test-sub' } }
      })
    )

    const output = captureEmf().raw().join('\n')
    expect(output.length).toBeGreaterThan(0)
    for (const secret of ['SELECT', 'set_config', 'folio_app', 'test-sub'])
      expect(output).not.toContain(secret)
    expect(output).not.toContain(orgId)
  })
})

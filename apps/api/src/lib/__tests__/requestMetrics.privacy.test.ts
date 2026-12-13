import { TelemetryModel, type AppError } from '@shared/config'
import { errAsync } from 'neverthrow'
import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it, vi } from 'vite-plus/test'

import { app } from '@/app.js'
import { organizationDb } from '@/modules/organizations/organization.db.js'
import { OrganizationService } from '@/modules/organizations/organization.service.js'
import { captureEmf } from '@/test/emf.js'
import { seedOwner } from '@/test/fixtures.js'

const EMAIL = 'victim@client.test'
const WALLET = `0x${'ab12'.repeat(10)}`
const AMOUNT = 123456.78
const QUERY_SECRET = 'hunter2-query-secret'

const FORBIDDEN_KEYS = ['req', 'res', 'headers', 'url', 'err', 'userId']

const lines = (count: number) =>
  vi.waitFor(() => expect(captureEmf().requests()).toHaveLength(count))

const request = (
  method: string,
  path: string,
  init: { headers?: Record<string, string>; body?: unknown } = {}
) =>
  app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer test-token',
        ...init.headers
      },
      ...(init.body !== undefined && { body: JSON.stringify(init.body) })
    })
  )

describe('request metrics privacy', () => {
  it('writes only allowlisted keys and none of the request values', async () => {
    const owner = await seedOwner()
    const attacker = uuidv7()
    const hostile = {
      'x-org-id': attacker,
      'x-forwarded-for': '203.0.113.9',
      'x-request-id': `${EMAIL} {"level":60}`,
      cookie: `session=${QUERY_SECRET}`
    }

    await request(
      'PUT',
      `/api/v1/users/${owner.id}?secret=${QUERY_SECRET}&orgId=${attacker}`,
      {
        headers: hostile,
        body: {
          name: WALLET,
          email: EMAIL,
          amount: AMOUNT,
          orgId: attacker,
          imagePath: `/account/${WALLET}.png`
        }
      }
    )
    await request('GET', `/api/v1/users/${WALLET}`, { headers: hostile })
    await request('GET', `/api/v1/users/me?email=${EMAIL}`, {
      headers: hostile
    })
    await request('GET', `/api/v1/nowhere/${WALLET}?secret=${QUERY_SECRET}`)
    await lines(4)

    const emitted = captureEmf().lines()
    for (const line of emitted) {
      expect(TelemetryModel.record.safeParse(line).success).toBe(true)
      for (const key of FORBIDDEN_KEYS) expect(line).not.toHaveProperty(key)
    }

    const output = captureEmf().raw().join('\n')
    for (const value of [
      EMAIL,
      WALLET,
      String(AMOUNT),
      QUERY_SECRET,
      'test-token',
      'test-sub',
      attacker,
      owner.id,
      '203.0.113.9'
    ])
      expect(output).not.toContain(value)
  })

  it('takes orgId only from the member the server resolved', async () => {
    const owner = await seedOwner()
    const attacker = uuidv7()

    await request('GET', `/api/v1/users/me?orgId=${attacker}`)
    await lines(1)

    const [line] = captureEmf().requests()
    expect(line?.orgId).toBe(owner.orgId)
    expect(captureEmf().raw().join('\n')).not.toContain(attacker)
  })

  it('never writes an X-Org-Id the caller is not a member of', async () => {
    await seedOwner()
    const attacker = uuidv7()

    await request('GET', '/api/v1/users/me', {
      headers: { 'x-org-id': attacker }
    })
    await lines(1)

    const [line] = captureEmf().requests()
    expect(line?.['http.response.status_code']).toBe(404)
    expect(line?.orgId).toBeUndefined()
    expect(captureEmf().raw().join('\n')).not.toContain(attacker)
  })

  it('writes the error class and never the error message', async () => {
    vi.spyOn(OrganizationService, 'resolveMember').mockReturnValue(
      errAsync(
        new Error(
          `duplicate key value violates unique constraint (${EMAIL}, ${WALLET})`
        ) as unknown as AppError
      )
    )

    await request('GET', '/api/v1/users/me')
    await lines(1)

    const [line] = captureEmf().requests()
    expect(line?.['error.type']).toBe('unhandled')
    const output = captureEmf().raw().join('\n')
    for (const text of ['duplicate key', EMAIL, WALLET])
      expect(output).not.toContain(text)
  })

  it('leaves out a database constraint failure and its values', async () => {
    const owner = await seedOwner()
    const duplicate = {
      cognitoSub: 'dup-sub-value',
      email: EMAIL,
      name: 'Duplicate',
      role: 'ANALYST' as const,
      orgId: owner.orgId
    }

    const result = await organizationDb({ orgId: owner.orgId }).run((tx) =>
      tx.user.createMany({ data: [duplicate, duplicate] })
    )

    expect(result.isErr()).toBe(true)
    const output = captureEmf().raw().join('\n')
    expect(output.length).toBeGreaterThan(0)
    for (const text of ['dup-sub-value', EMAIL, 'Unique constraint'])
      expect(output).not.toContain(text)
  })
})

import pino from 'pino'
import { v7 as uuidv7 } from 'uuid'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { captureEmf } from '@/test/emf.js'
import { addMembership, seedOwner, send } from '@/test/fixtures.js'

// The rule only applies in production, so this file runs the app as production does.
vi.mock('@/config/env.js', async (importOriginal) => {
  const { env } = await importOriginal<typeof import('@/config/env.js')>()

  return { env: { ...env, NODE_ENV: 'production' } }
})

const { app } = await import('@/app.js')
const { logger } = await import('@/config/logger.js')

let lines: Record<string, unknown>[] = []

// Swap pino's destination so the test reads the exact JSON lines the app writes.
const stream = { write: (line: string) => lines.push(JSON.parse(line)) }
;(logger as unknown as Record<symbol, unknown>)[pino.symbols.streamSym] = stream

beforeEach(() => {
  lines = []
})

// The auto-log lines are the ones that carry the request; the EMF line covers every request.
// Both hooks run after the response returns: the EMF line comes from the later one, so wait for it first.
const requestLines = async (path: string) => {
  await vi.waitFor(() => expect(captureEmf().requests()).toHaveLength(1))

  return lines.filter(
    (line) =>
      typeof line.request === 'object' &&
      String((line.request as { url?: string }).url).endsWith(path)
  )
}

describe('API request logging in production', () => {
  it('writes no request line for a successful request', async () => {
    await seedOwner()

    const res = await send(app, 'GET', '/api/v1/users/me', {
      token: 'test-token'
    })

    expect(res.status).toBe(200)
    expect(await requestLines('/api/v1/users/me')).toEqual([])
  })

  it('keeps the request line for a 4xx the macro returns without throwing', async () => {
    const res = await send(app, 'GET', '/api/v1/users/me')

    expect(res.status).toBe(401)
    expect(
      (await requestLines('/api/v1/users/me')).length
    ).toBeGreaterThanOrEqual(1)
  })

  it('keeps the request line for a thrown 404', async () => {
    await seedOwner()
    const path = `/api/v1/users/${uuidv7()}`

    const res = await send(app, 'GET', path, { token: 'test-token' })

    expect(res.status).toBe(404)
    expect((await requestLines(path)).length).toBeGreaterThanOrEqual(1)
  })

  it('keeps the request line for a 5xx, with its request id', async () => {
    const { OrganizationService } =
      await import('@/modules/organizations/organization.service.js')
    const { errAsync } = await import('neverthrow')
    vi.spyOn(OrganizationService, 'resolveMember').mockReturnValue(
      errAsync(new Error('boom')) as never
    )

    const res = await send(app, 'GET', '/api/v1/users/me', {
      token: 'test-token',
      headers: { 'x-request-id': 'bff-req-500' }
    })

    expect(res.status).toBe(500)
    const kept = await requestLines('/api/v1/users/me')
    expect(kept.length).toBeGreaterThanOrEqual(1)
    for (const line of kept) expect(line.requestId).toBe('bff-req-500')
  })

  it('a request line carries the X-Org-Id firm orgId and that firm member id', async () => {
    await seedOwner('test-token', 'Firm A')
    const b = await seedOwner('other-token', 'Firm B')
    const row = await addMembership(b.orgId, 'test-token', 'REVIEWER')
    const path = `/api/v1/users/${uuidv7()}`

    const res = await send(app, 'GET', path, {
      token: 'test-token',
      orgId: b.orgId
    })

    expect(res.status).toBe(404)
    const kept = await requestLines(path)
    expect(kept.length).toBeGreaterThanOrEqual(1)
    for (const line of kept)
      expect(line).toMatchObject({ orgId: b.orgId, memberId: row.id })
  })
})

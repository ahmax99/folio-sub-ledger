import { errAsync } from 'neverthrow'
import { v7 as uuidv7 } from 'uuid'
import { describe, expect, it, vi } from 'vite-plus/test'

import { app } from '@/app.js'
import type { AppError } from '@/error/lib/AppError.js'
import { OrganizationService } from '@/modules/organizations/organization.service.js'
import { routes } from '@/routes/index.js'
import { captureEmf } from '@/test/emf.js'
import { seedOwner, send } from '@/test/fixtures.js'
import type { Token } from '@/test/identities.js'

// Through the real app, so #94's request context (request id, orgId) is in place as in production.
const call = (method: string, path: string, token?: Token, body?: unknown) =>
  send(app, method, path, { token, body })

// Hooks run after the response is returned, so wait for the line instead of racing it.
const lines = (count: number) =>
  vi.waitFor(() => expect(captureEmf().requests()).toHaveLength(count))

describe('requestMetrics', () => {
  it('records the route template, not the id in the path', async () => {
    const owner = await seedOwner()

    await call('GET', `/api/v1/users/${owner.id}`, 'test-token')

    await lines(1)
    const [line] = captureEmf().requests()
    expect(line?.['http.route']).toBe('/api/v1/users/:id')
    expect(line?.['http.request.method']).toBe('GET')
    expect(line?.['http.response.status_code']).toBe(200)
    expect(line?.orgId).toBe(owner.orgId)
    expect(captureEmf().raw().join()).not.toContain(owner.id)
  })

  // One real request per declared route, each about 0.5 s against the CI database: the time grows with every new route.
  it(
    'emits exactly one line per declared route, named by its template',
    {
      timeout: 30_000
    },
    async () => {
      await seedOwner()
      const declared = routes.routes.filter(({ method }) => method !== 'ALL')

      for (const [index, { method, path }] of declared.entries()) {
        const url = path.replace(/:\w+/g, uuidv7()).replace('*', 'photo.png')
        await call(method, url, 'test-token')
        await lines(index + 1)
      }

      const emitted = captureEmf().requests()
      expect(emitted.map((line) => line['http.route'])).toEqual(
        declared.map(({ path }) => path)
      )
      expect(
        new Set(emitted.map((line) => line['http.route'])).size
      ).toBeLessThanOrEqual(declared.length + 1)
    }
  )

  it('records the placeholder and status 404 for an undeclared path', async () => {
    await call('GET', '/api/v1/nothing-here', 'test-token')

    await lines(1)
    const [line] = captureEmf().requests()
    expect(line?.['http.route']).toBe('unmatched')
    expect(line?.['http.response.status_code']).toBe(404)
    expect(captureEmf().raw().join()).not.toContain('nothing-here')
  })

  it('records the placeholder for an undeclared path in the real app composition', async () => {
    await send(app, 'GET', '/somewhere/else')
    await lines(1)
    await send(app, 'GET', '/')
    await lines(2)

    const [outside, root] = captureEmf().requests()
    expect(outside?.['http.route']).toBe('unmatched')
    expect(outside?.['error.type']).toBe('NOT_FOUND')
    expect(root?.['http.route']).toBe('/')
    expect(captureEmf().raw().join()).not.toContain('somewhere')
  })

  it('carries the BFF request id on the request line and its database lines', async () => {
    const owner = await seedOwner()

    await send(app, 'GET', `/api/v1/users/${owner.id}`, {
      token: 'test-token',
      headers: { 'x-request-id': 'bff-req-123' }
    })

    await lines(1)
    const emitted = captureEmf().lines()
    expect(emitted.some((line) => line['db.operation.name'])).toBe(true)
    for (const line of emitted) expect(line.requestId).toBe('bff-req-123')
  })

  it.each([
    ['a missing token', 401, 'UNAUTHORIZED'],
    ['a Zod failure', 400, 'BAD_REQUEST'],
    ['a forbidden caller', 403, 'FORBIDDEN']
  ] as const)('counts no error for %s', async (name, status, errorType) => {
    const owner = await seedOwner()
    const requests = {
      'a missing token': () => call('GET', '/api/v1/users/me'),
      'a Zod failure': () =>
        call('PUT', `/api/v1/users/${owner.id}`, 'test-token', { name: 123 }),
      'a forbidden caller': async () => {
        const { addAnalyst } = await import('@/test/fixtures.js')
        await addAnalyst(owner.orgId)

        return call('PUT', `/api/v1/users/${owner.id}`, 'analyst-token', {
          name: 'Renamed'
        })
      }
    }

    await requests[name]()

    await lines(1)
    const [line] = captureEmf().requests()
    expect(line?.['http.response.status_code']).toBe(status)
    expect(line?.['error.type']).toBe(errorType)
    expect(line?.['http.server.request.errors']).toBe(0)
  })

  it('counts an unhandled error as a 500 and one error', async () => {
    vi.spyOn(OrganizationService, 'findMember').mockReturnValue(
      errAsync(new Error('boom') as unknown as AppError)
    )

    await call('GET', '/api/v1/users/me', 'test-token')

    await lines(1)
    const [line] = captureEmf().requests()
    expect(line?.['http.response.status_code']).toBe(500)
    expect(line?.['error.type']).toBe('unhandled')
    expect(line?.['http.server.request.errors']).toBe(1)
  })
})

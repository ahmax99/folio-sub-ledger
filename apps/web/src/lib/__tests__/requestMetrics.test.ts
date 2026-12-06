import { describe, expect, it, vi } from 'vite-plus/test'

import { withRequestContext } from '@/lib/requestContext.server'
import {
  requestMetricsMiddleware,
  serverFnNameMiddleware
} from '@/lib/requestMetrics'
import { SERVER_ROUTES } from '@/lib/routes'
import { captureEmf } from '@/test/emf'

type Call = {
  headers?: Record<string, string>
  pathname?: string
  handlerType?: 'router' | 'serverFn'
  serverFnName?: string
  method?: string
  outcome?: Response | Error
}

type Server = (args: unknown) => Promise<unknown>

const serverOf = (middleware: unknown) =>
  (middleware as { options: { server: Server } }).options.server

// server.ts runs every request inside withRequestContext, which holds the request id and the server function name.
const inRequest = async <T>(
  work: () => Promise<T>,
  headers: Record<string, string> = {}
) => {
  let result: T | undefined
  await withRequestContext(
    new Request('http://app.test/', { headers }),
    async () => {
      result = await work()

      return new Response(null)
    }
  )

  return result as T
}

// Start runs the function middleware inside next(); the fake does the same so the name travels as it would.
const call = async ({
  headers,
  pathname = '/',
  handlerType = 'router',
  serverFnName,
  method = 'GET',
  outcome = new Response(null, { status: 200 })
}: Call = {}) => {
  const next = vi.fn(async () => {
    if (serverFnName)
      await serverOf(serverFnNameMiddleware)({
        serverFnMeta: { id: 'abc123', name: serverFnName, filename: 'x.ts' },
        next: async () => ({ result: 'ok' })
      })
    if (outcome instanceof Error) throw outcome

    return { response: outcome }
  })

  const result = await inRequest(
    () =>
      serverOf(requestMetricsMiddleware)({
        pathname,
        handlerType,
        request: new Request(`http://app.test${pathname}`, { method }),
        next
      }),
    headers
  )

  return { result, next }
}

const only = () => {
  const lines = captureEmf().requests()
  expect(lines).toHaveLength(1)

  return lines[0]!
}

describe('requestMetricsMiddleware', () => {
  it('names a server function call by its function name', async () => {
    await call({
      pathname: '/_serverFn/9f2c0e',
      handlerType: 'serverFn',
      serverFnName: 'getSession',
      method: 'POST'
    })

    const line = only()
    expect(line['http.route']).toBe('getSession')
    expect(line['http.request.method']).toBe('POST')
    expect(line['http.response.status_code']).toBe(200)
    expect(line.service).toBe('bff')
    expect(captureEmf().raw().join('')).not.toContain('_serverFn')
  })

  it('keeps the outermost name when a server function calls another', async () => {
    const nested = vi.fn(async () => {
      await serverOf(serverFnNameMiddleware)({
        serverFnMeta: { id: '1', name: 'outer', filename: 'x.ts' },
        next: async () => {
          await serverOf(serverFnNameMiddleware)({
            serverFnMeta: { id: '2', name: 'inner', filename: 'x.ts' },
            next: async () => ({ result: 'ok' })
          })

          return { result: 'ok' }
        }
      })

      return { response: new Response(null) }
    })

    await inRequest(() =>
      serverOf(requestMetricsMiddleware)({
        pathname: '/_serverFn/1',
        handlerType: 'serverFn',
        request: new Request('http://app.test/_serverFn/1', { method: 'POST' }),
        next: nested
      })
    )

    expect(only()['http.route']).toBe('outer')
  })

  it('ignores a server function that runs outside any request', async () => {
    await expect(
      serverOf(serverFnNameMiddleware)({
        serverFnMeta: { id: '1', name: 'direct', filename: 'x.ts' },
        next: async () => ({ result: 'ok' })
      })
    ).resolves.toEqual({ result: 'ok' })
    expect(captureEmf().raw()).toEqual([])
  })

  it('does not name a page request after a server function its loader ran', async () => {
    await call({ pathname: '/organization/members', serverFnName: 'loadMe' })

    expect(only()['http.route']).toBe('page')
  })

  it('records the placeholder for a server function that never ran', async () => {
    await call({ handlerType: 'serverFn', pathname: '/_serverFn/unknown' })

    expect(only()['http.route']).toBe('unmatched')
  })

  it.each(Object.values(SERVER_ROUTES))(
    'names %s by its own template',
    async (path) => {
      await call({ pathname: path })

      expect(only()['http.route']).toBe(path)
    }
  )

  it.each([
    '/api/unknown',
    '/api/auth/login/',
    '/api/auth/login/extra',
    '/api/images/abc'
  ])('records the placeholder for the undeclared path %s', async (path) => {
    await call({ pathname: path })

    expect(only()['http.route']).toBe('unmatched')
    expect(captureEmf().raw().join('')).not.toContain(path)
  })

  it.each(['/', '/organization/members', '/account/edit'])(
    'records page for the page request %s',
    async (path) => {
      await call({ pathname: path })

      expect(only()['http.route']).toBe('page')
      expect(captureEmf().raw().join('')).not.toContain(path)
    }
  )

  it('counts a 5xx response as an error and a 4xx or 3xx as none', async () => {
    await call({ outcome: new Response(null, { status: 500 }) })
    await call({ outcome: new Response(null, { status: 403 }) })
    await call({ outcome: new Response(null, { status: 307 }) })

    const [serverError, forbidden, redirect] = captureEmf().requests()
    expect(serverError?.['http.server.request.errors']).toBe(1)
    expect(serverError?.['error.type']).toBe('unhandled')
    expect(forbidden?.['http.server.request.errors']).toBe(0)
    expect(forbidden?.['error.type']).toBeUndefined()
    expect(redirect?.['http.server.request.errors']).toBe(0)
  })

  it('records a thrown error as a 500 and rethrows it', async () => {
    await expect(
      call({ outcome: new Error('database exploded for victim@client.test') })
    ).rejects.toThrow('database exploded')

    const line = only()
    expect(line['http.response.status_code']).toBe(500)
    expect(line['http.server.request.errors']).toBe(1)
    expect(line['error.type']).toBe('unhandled')
    expect(captureEmf().raw().join('')).not.toContain('victim@client.test')
  })

  it('returns the result of the next middleware unchanged', async () => {
    const response = new Response('body', { status: 200 })

    const { result, next } = await call({ outcome: response })

    expect(next).toHaveBeenCalledOnce()
    expect(result).toEqual({ response })
  })

  it('carries the request id that the API log lines also get', async () => {
    await call({ headers: { 'x-amz-cf-id': 'cf-req-123' } })

    expect(only().requestId).toBe('cf-req-123')
  })

  it('records a non-negative duration in both the metric and the property', async () => {
    await call()

    const line = only()
    expect(line['http.server.request.duration']).toBeGreaterThanOrEqual(0)
    expect(line.durationMs).toBe(line['http.server.request.duration'])
  })
})

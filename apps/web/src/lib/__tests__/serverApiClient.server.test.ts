import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { getTokens } from '@/features/auth/server/token.server'
import { captureEmf } from '@/test/emf'

import { withRequestContext } from '../requestContext.server'
import { serverApiClient, serverAuthApiClient } from '../serverApiClient.server'
import { signingHook } from '../sig4.server'

vi.mock('@/config/env.server', () => ({
  env: {
    NODE_ENV: 'production',
    BACKEND_INTERNAL_URL: 'http://backend.test',
    DEPLOY_ENVIRONMENT: 'local',
    METRICS_NAMESPACE: 'folio-test'
  }
}))
vi.mock('@/config/logger.server', () => ({ logger: { child: () => ({}) } }))
vi.mock('@/lib/requestLogging.server', () => ({
  logBeforeRequest: () => () => undefined,
  logAfterResponse: () => () => undefined
}))
vi.mock('@/features/auth/server/token.server', () => ({
  getTokens: vi.fn()
}))
vi.mock('../sig4.server', () => ({ signingHook: vi.fn() }))
vi.mock('@sentry/tanstackstart-react', () => ({
  setTag: vi.fn(),
  getTraceData: () => ({
    'sentry-trace': '4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-1',
    baggage: 'sentry-environment=dev'
  })
}))

const TRACE_HEADERS = ['x-request-id', 'sentry-trace', 'baggage'] as const

// Calls the client inside an incoming BFF request, as a server function would.
const duringRequest = (call: () => Promise<unknown>) =>
  withRequestContext(
    new Request('http://app.test/', { headers: { 'x-amz-cf-id': 'cf-req-1' } }),
    async () => {
      await call()

      return new Response()
    }
  )

describe('serverAuthApiClient', () => {
  let idTokenSeenBySigner: string | null | undefined
  let headersSeenBySigner: Headers | undefined

  beforeEach(() => {
    idTokenSeenBySigner = undefined
    headersSeenBySigner = undefined
    vi.mocked(signingHook).mockReset()
    vi.mocked(signingHook).mockImplementation(async ({ request }) => {
      idTokenSeenBySigner = request.headers.get('X-Id-Token')
      headersSeenBySigner = new Headers(request.headers)
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}))
    )
  })

  it('sets the ID token before SigV4 signs the request', async () => {
    vi.mocked(getTokens).mockResolvedValue({
      idToken: 'id-token',
      accessToken: 'access-token'
    })

    await serverAuthApiClient.get('users/me').json()

    expect(signingHook).toHaveBeenCalledOnce()
    expect(idTokenSeenBySigner).toBe('id-token')
  })

  it.each([
    ['serverAuthApiClient', serverAuthApiClient],
    ['serverApiClient', serverApiClient]
  ])(
    '%s sets the request id and the Sentry trace before SigV4 signs the request',
    async (_, client) => {
      vi.mocked(getTokens).mockResolvedValue({
        idToken: 'id-token',
        accessToken: 'access-token'
      })

      await duringRequest(() => client.get('users/me').json())

      expect(signingHook).toHaveBeenCalledOnce()
      expect(
        Object.fromEntries(
          TRACE_HEADERS.map((name) => [name, headersSeenBySigner?.get(name)])
        )
      ).toEqual({
        'x-request-id': 'cf-req-1',
        'sentry-trace': '4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-1',
        baggage: 'sentry-environment=dev'
      })
    }
  )

  it('rejects with UNAUTHORIZED without signing when there is no ID token', async () => {
    vi.mocked(getTokens).mockResolvedValue({
      idToken: undefined,
      accessToken: 'access-token'
    })

    await expect(serverAuthApiClient.get('users/me')).rejects.toMatchObject({
      code: 'UNAUTHORIZED'
    })
    expect(signingHook).not.toHaveBeenCalled()
  })
})

const clientLines = () =>
  captureEmf()
    .lines()
    .filter((line) => line['url.template'] !== undefined)

describe('backend call timing', () => {
  beforeEach(() => {
    vi.mocked(getTokens).mockResolvedValue({
      idToken: 'id-token',
      accessToken: 'access-token'
    })
    // The real signer returns a new Request; the timing must survive that replacement.
    vi.mocked(signingHook).mockReset()
    vi.mocked(signingHook).mockImplementation(
      async ({ request }) => new Request(request)
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}))
    )
  })

  it.each([
    ['serverAuthApiClient', serverAuthApiClient],
    ['serverApiClient', serverApiClient]
  ])(
    'times a %s call with its declared template and status, though signing replaces the request',
    async (_name, client) => {
      await client.get('users/me', { context: { route: '/api/v1/users/me' } })

      const [line] = clientLines()
      expect(clientLines()).toHaveLength(1)
      expect(line?.['url.template']).toBe('/api/v1/users/me')
      expect(line?.['http.request.method']).toBe('GET')
      expect(line?.['http.response.status_code']).toBe(200)
      expect(line?.['http.client.request.duration']).toBeGreaterThanOrEqual(0)
      expect(line?.service).toBe('bff')
      expect(line).not.toHaveProperty('http.route')
    }
  )

  it('records the placeholder when the call declares no route', async () => {
    await serverAuthApiClient.get('users/me')

    expect(clientLines()[0]?.['url.template']).toBe('unmatched')
  })

  it('puts neither the path id nor the query string in any line', async () => {
    await serverAuthApiClient.get('users/id-9f31?token=hunter2', {
      context: { route: '/api/v1/users/:id' }
    })

    const output = captureEmf().raw().join('')
    expect(output).toContain('/api/v1/users/:id')
    expect(output).not.toContain('id-9f31')
    expect(output).not.toContain('hunter2')
  })

  it('times each attempt of a retried GET on its own', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({}))

    await serverAuthApiClient.get('users/me', {
      context: { route: '/api/v1/users/me' }
    })

    const lines = clientLines()
    expect(lines.map((line) => line['http.response.status_code'])).toEqual([
      503, 200
    ])
    // ky waits 300 ms before the retry, and that wait is not part of the second attempt.
    expect(lines[1]?.durationMs).toBeLessThan(200)
  })

  it('times a 401 before the client rejects it', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 401 }))

    await expect(
      serverAuthApiClient.get('users/me', {
        context: { route: '/api/v1/users/me' }
      })
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

    expect(clientLines()[0]?.['http.response.status_code']).toBe(401)
  })

  it('starts the clock after the token lookup, not before it', async () => {
    vi.mocked(getTokens).mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80))

      return { idToken: 'id-token', accessToken: 'access-token' }
    })

    await serverAuthApiClient.get('users/me', {
      context: { route: '/api/v1/users/me' }
    })

    expect(clientLines()[0]?.durationMs).toBeLessThan(60)
  })

  it('writes no line when there is no ID token and nothing was sent', async () => {
    vi.mocked(getTokens).mockResolvedValue({
      idToken: undefined,
      accessToken: 'access-token'
    })

    await expect(serverAuthApiClient.get('users/me')).rejects.toMatchObject({
      code: 'UNAUTHORIZED'
    })

    expect(clientLines()).toEqual([])
  })
})

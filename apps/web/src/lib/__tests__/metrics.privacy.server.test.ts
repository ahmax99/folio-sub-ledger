import { TelemetryModel } from '@shared/config'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { getTokens } from '@/features/auth/server/token.server'
import { requestMetricsMiddleware } from '@/lib/requestMetrics'
import { captureEmf } from '@/test/emf'

import { serverAuthApiClient } from '../serverApiClient.server'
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

const EMAIL = 'victim@client.test'
const WALLET = `0x${'ab12'.repeat(10)}`
const TX_HASH = `0x${'cd34'.repeat(16)}`
const AMOUNT = 123456.78
const QUERY_SECRET = 'hunter2-query-secret'
const BEARER = 'bearer-token-9f3a'
const ID_TOKEN = 'id-token-7c1d'
const COOKIE = 'cookie-session-value-5e2b'

const SEEDED = [
  EMAIL,
  WALLET,
  TX_HASH,
  String(AMOUNT),
  QUERY_SECRET,
  BEARER,
  ID_TOKEN,
  COOKIE
]

const FORBIDDEN_KEYS = ['req', 'res', 'headers', 'url', 'err', 'userId']

const hostileHeaders = {
  authorization: `Bearer ${BEARER}`,
  'x-id-token': ID_TOKEN,
  cookie: `auth_session=${COOKIE}`
}

const callMiddleware = (
  pathname: string,
  init: { method?: string; outcome?: Response | Error } = {}
) => {
  const { method = 'GET', outcome = new Response(null, { status: 200 }) } = init
  const server = (
    requestMetricsMiddleware as unknown as {
      options: { server: (args: unknown) => Promise<unknown> }
    }
  ).options.server

  return server({
    pathname,
    handlerType: pathname.startsWith('/_serverFn/') ? 'serverFn' : 'router',
    request: new Request(`http://app.test${pathname}?email=${EMAIL}`, {
      method,
      headers: hostileHeaders,
      ...(method !== 'GET' && {
        body: JSON.stringify({ amount: AMOUNT, wallet: WALLET })
      })
    }),
    next: async () => {
      if (outcome instanceof Error) throw outcome

      return { response: outcome }
    }
  })
}

describe('BFF request metrics privacy', () => {
  beforeEach(() => {
    vi.mocked(getTokens).mockResolvedValue({
      idToken: ID_TOKEN,
      accessToken: 'access-token'
    })
    vi.mocked(signingHook).mockReset()
    vi.mocked(signingHook).mockImplementation(
      async ({ request }) => new Request(request)
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}))
    )
  })

  it('writes only allowlisted keys and none of the seeded request values', async () => {
    await callMiddleware(`/account/${WALLET}`)
    await callMiddleware(`/organization/members/${TX_HASH}`, {
      outcome: new Response(null, { status: 307 })
    })
    await callMiddleware(`/api/images/${WALLET}`, { method: 'POST' })
    await callMiddleware(`/api/unknown/${EMAIL}`)
    await callMiddleware('/api/config')
    await callMiddleware('/_serverFn/0f9a77', { method: 'POST' })
    await expect(
      callMiddleware('/', {
        outcome: new Error(`failed for ${EMAIL} paying ${AMOUNT} to ${WALLET}`)
      })
    ).rejects.toThrow('failed for')
    await serverAuthApiClient.get(
      `users/${WALLET}?email=${EMAIL}&secret=${QUERY_SECRET}`,
      { context: { route: '/api/v1/users/:id' } }
    )
    await serverAuthApiClient.post('organizations', {
      json: { name: EMAIL, amount: AMOUNT, tx: TX_HASH },
      headers: hostileHeaders,
      context: { route: '/api/v1/organizations/' }
    })

    const lines = captureEmf().lines()
    expect(lines).toHaveLength(9)
    for (const line of lines) {
      expect(TelemetryModel.record.safeParse(line).success).toBe(true)
      for (const key of FORBIDDEN_KEYS) expect(line).not.toHaveProperty(key)
    }

    const output = captureEmf().raw().join('\n')
    for (const value of SEEDED) expect(output).not.toContain(value)
    for (const text of ['failed for', 'backend.test', 'app.test'])
      expect(output).not.toContain(text)
  })

  it('writes no orgId, since the BFF never resolves a firm', async () => {
    await callMiddleware('/organization/members')
    await serverAuthApiClient.get('users', {
      context: { route: '/api/v1/users/' }
    })

    for (const line of captureEmf().lines())
      expect(line).not.toHaveProperty('orgId')
  })
})

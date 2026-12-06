import * as Sentry from '@sentry/tanstackstart-react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { sentryServerOptions } from '@/features/error/server/sentryConfig.server'
import {
  requestMetricsMiddleware,
  serverFnNameMiddleware
} from '@/lib/requestMetrics'
import { captureEmf } from '@/test/emf'

const envelopes: unknown[] = []

// Keys only our EMF lines write, so any of them in Sentry means a line reached it.
const EMF_ONLY_KEYS = [
  '_aws',
  'CloudWatchMetrics',
  'faas.instance',
  'faas.version',
  'durationMs',
  'url.template',
  'error.type'
]

// Log integrations that would carry an EMF line, or any other log line, into Sentry.
const LOG_INTEGRATIONS = ['Pino', 'ConsoleLogs', 'Consola', 'Winston']

beforeAll(() => {
  Sentry.init({
    ...sentryServerOptions,
    dsn: 'https://public@sentry.example.com/1',
    enabled: true,
    transport: () => ({
      send: async (envelope: unknown) => {
        envelopes.push(envelope)

        return {}
      },
      flush: async () => true
    })
  })
})

afterAll(() => Sentry.close())

const serverOf = (middleware: unknown) =>
  (middleware as { options: { server: (args: unknown) => Promise<unknown> } })
    .options.server

describe('BFF Sentry stays free of telemetry data', () => {
  it('carries no EMF property in an event, span or breadcrumb', async () => {
    await Sentry.startSpan({ name: 'test request' }, async () => {
      await serverOf(requestMetricsMiddleware)({
        pathname: '/_serverFn/9f2c0e',
        handlerType: 'serverFn',
        request: new Request('http://app.test/_serverFn/9f2c0e', {
          method: 'POST'
        }),
        next: vi.fn(async () => {
          await serverOf(serverFnNameMiddleware)({
            serverFnMeta: { id: '1', name: 'getSession', filename: 'x.ts' },
            next: async () => ({ result: 'ok' })
          })

          return { response: new Response(null, { status: 500 }) }
        })
      })
    })
    Sentry.captureException(new Error('example failure'))
    await Sentry.flush(2000)

    expect(captureEmf().requests()).toHaveLength(1)
    const output = JSON.stringify(envelopes)
    expect(output).toContain('example failure')
    for (const key of EMF_ONLY_KEYS) expect(output).not.toContain(key)
  })

  it('keeps every log integration off, so EMF lines cannot reach Sentry', () => {
    const client = Sentry.getClient()

    expect(client).toBeDefined()
    for (const name of LOG_INTEGRATIONS)
      expect(client?.getIntegrationByName(name), name).toBeUndefined()
    expect(sentryServerOptions?.beforeSendLog).toBeUndefined()
  })
})

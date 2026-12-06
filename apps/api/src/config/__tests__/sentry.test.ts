import * as Sentry from '@sentry/bun'
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test'

import { app } from '@/app.js'
import { sentryOptions } from '@/config/sentry.js'
import { seedOwner, send } from '@/test/fixtures.js'

const envelopes: unknown[] = []

// Keys only our EMF lines write. Sentry's own Prisma spans already carry db.operation.name, so it is not a signal.
const EMF_ONLY_KEYS = [
  '_aws',
  'CloudWatchMetrics',
  'faas.instance',
  'faas.version',
  'durationMs',
  'db.collection.name',
  'error.type',
  'http.route'
]

// Log integrations that would carry an EMF line, or any other log line, into Sentry.
const LOG_INTEGRATIONS = ['Pino', 'ConsoleLogs', 'Consola', 'Winston']

beforeAll(() => {
  // The tests run under Node; the SDK reads only these two members of the Bun global at init.
  Object.assign(globalThis, {
    Bun: { version: 'test', serve: () => undefined }
  })

  Sentry.init({
    ...sentryOptions,
    dsn: 'https://public@sentry.example.com/1',
    enabled: true,
    transport: () => ({
      send: async (envelope) => {
        envelopes.push(envelope)

        return {}
      },
      flush: async () => true
    })
  })
})

afterAll(async () => {
  await Sentry.close()
  Reflect.deleteProperty(globalThis, 'Bun')
})

describe('Sentry stays free of telemetry data', () => {
  it('carries no orgId or EMF property in an event, span or breadcrumb', async () => {
    const { orgId } = await seedOwner()

    await Sentry.startSpan({ name: 'test request' }, () =>
      send(app, 'GET', '/api/v1/users/me', { token: 'test-token' })
    )
    Sentry.captureException(new Error('example failure'))
    await Sentry.flush(2000)

    const output = JSON.stringify(envelopes)
    expect(output).toContain('example failure')
    expect(output, 'no span reached the transport').toContain('test request')
    expect(output).not.toContain(orgId)
    for (const key of EMF_ONLY_KEYS) expect(output).not.toContain(key)
  })

  it('keeps every log integration off, so EMF lines cannot reach Sentry', () => {
    const client = Sentry.getClient()

    expect(client).toBeDefined()
    for (const name of LOG_INTEGRATIONS)
      expect(client?.getIntegrationByName(name), name).toBeUndefined()
    expect(sentryOptions.beforeSendLog).toBeUndefined()
  })
})

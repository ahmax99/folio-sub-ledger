import { AppError, ERROR_DEFINITIONS } from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'

import {
  logAfterResponse,
  logBeforeRequest,
  withRequestLogging
} from '../requestLogging.server'

const log = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }))

vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))
vi.mock('@/config/logger.server', () => ({
  logger: { child: () => log }
}))

const request = new Request('http://app.test/api/account', { method: 'PUT' })

describe('withRequestLogging', () => {
  it('passes the handler response through', async () => {
    const response = new Response('ok', { status: 201 })

    const handled = await withRequestLogging(async () => response)({ request })

    expect(handled).toBe(response)
  })

  it('turns a thrown AppError into its JSON error response', async () => {
    const handled = await withRequestLogging(async () => {
      throw new AppError('BAD_REQUEST', 'Invalid', { name: 'Required' })
    })({ request })

    expect(handled.status).toBe(400)
    expect(await handled.json()).toEqual({
      error: { message: 'Invalid', fields: { name: 'Required' } }
    })
  })
})

const leak = 'refused Jane Doe -> Jane Smith'

describe('withRequestLogging for an unexpected error', () => {
  it.each([
    ['an Error', new Error(leak), new Error(leak)],
    ['a string', leak, new Error(leak)],
    ['an object', { reason: leak }, new Error(JSON.stringify({ reason: leak }))]
  ])(
    'a server route that throws %s returns 500 with the generic message and reports the original to Sentry',
    async (_, thrown, cause) => {
      const handled = await withRequestLogging(async () => {
        throw thrown
      })({ request })

      expect(handled.status).toBe(500)
      const text = await handled.text()
      expect(text).not.toContain('Jane')
      expect(JSON.parse(text)).toEqual({
        error: { message: ERROR_DEFINITIONS.INTERNAL_ERROR.message }
      })
      expect(vi.mocked(captureError)).toHaveBeenCalledWith(
        expect.objectContaining({ cause })
      )
    }
  )

  it('logs the failure with the request, status, duration and error, and nothing else', async () => {
    const thrown = new Error(leak)

    await withRequestLogging(async () => {
      throw thrown
    })({ request })

    const [fields, message] = log.error.mock.lastCall ?? []
    expect(message).toBe('Request failed')
    expect(Object.keys(fields).sort()).toEqual([
      'durationMs',
      'error',
      'req',
      'res'
    ])
    expect(fields).toMatchObject({
      req: { method: 'PUT', url: '/api/account' },
      res: { status: 500 },
      durationMs: expect.any(Number),
      error: { cause: thrown }
    })
  })
})

describe('backend call logging', () => {
  it('logs the request and the response status', () => {
    const log = { info: vi.fn() }
    const response = new Response(null, { status: 204 })

    logBeforeRequest(log as never)({ request })
    logAfterResponse(log as never)({ request, response })

    expect(log.info).toHaveBeenNthCalledWith(
      1,
      { req: { method: 'PUT', url: 'http://app.test/api/account' } },
      'Calling backend'
    )
    expect(log.info).toHaveBeenNthCalledWith(
      2,
      {
        req: { method: 'PUT', url: 'http://app.test/api/account' },
        res: { status: 204 }
      },
      'Backend responded'
    )
  })
})

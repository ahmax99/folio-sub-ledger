import { Elysia } from 'elysia'
import { expect, it, vi } from 'vite-plus/test'

import { markInitialized } from '@/config/metrics.js'
import { requestMetrics } from '@/lib/requestMetrics.js'
import { captureEmf } from '@/test/emf.js'

// A separate file: every test file gets fresh modules, so this process has not served a request yet.
it('marks only the first request of a process as a cold start', async () => {
  markInitialized()
  const app = new Elysia().use(requestMetrics).get('/ping', () => 'ok')

  await app.handle(new Request('http://localhost/ping'))
  await vi.waitFor(() => expect(captureEmf().lines()).toHaveLength(1))
  await app.handle(new Request('http://localhost/ping'))
  await vi.waitFor(() => expect(captureEmf().lines()).toHaveLength(2))

  const [first, second] = captureEmf().lines()
  expect(first?.['faas.coldstart']).toBe(1)
  expect(first?.['faas.init_duration']).toBeGreaterThanOrEqual(0)
  expect(second?.['faas.coldstart']).toBe(0)
  expect(second).not.toHaveProperty('faas.init_duration')
})

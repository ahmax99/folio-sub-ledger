import { describe, expect, it, vi } from 'vite-plus/test'

import { markInitialized } from '@/config/metrics.server'
import { requestMetricsMiddleware } from '@/lib/requestMetrics'
import { captureEmf } from '@/test/emf'

// Its own file: cold-start state is per module, and a fresh file starts with fresh modules.
const request = () => {
  const { server } = (
    requestMetricsMiddleware as unknown as {
      options: { server: (args: unknown) => Promise<unknown> }
    }
  ).options

  return server({
    pathname: '/',
    handlerType: 'router',
    request: new Request('http://app.test/'),
    next: vi.fn(async () => ({ response: new Response(null) }))
  })
}

describe('cold start', () => {
  it('marks only the first request, with its init duration', async () => {
    markInitialized()

    await request()
    await request()

    const [first, second] = captureEmf().requests()
    expect(first?.['faas.coldstart']).toBe(1)
    expect(first?.['faas.init_duration']).toBeGreaterThanOrEqual(0)
    expect(second?.['faas.coldstart']).toBe(0)
    expect(second).not.toHaveProperty('faas.init_duration')
  })
})

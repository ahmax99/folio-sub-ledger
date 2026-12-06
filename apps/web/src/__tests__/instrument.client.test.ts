import { init, replayIntegration } from '@sentry/tanstackstart-react'
import { describe, expect, it, vi } from 'vite-plus/test'

vi.mock('@sentry/tanstackstart-react', () => ({
  init: vi.fn(),
  replayIntegration: vi.fn(() => ({}))
}))

describe('instrument.client', () => {
  it('initialises Replay with maskAllText and blockAllMedia true', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          sentry: {
            dsn: 'https://dsn.test/1',
            environment: 'test',
            tracesSampleRate: 0
          }
        })
      )
    )

    await import('../instrument.client')
    await vi.waitFor(() => expect(init).toHaveBeenCalledOnce())

    expect(replayIntegration).toHaveBeenCalledWith(
      expect.objectContaining({ maskAllText: true, blockAllMedia: true })
    )
    vi.unstubAllGlobals()
  })
})

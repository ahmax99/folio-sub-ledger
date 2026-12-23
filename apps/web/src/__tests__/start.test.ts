import type { AsyncLocalStorage } from 'node:async_hooks'

import { defaultSerovalPlugins } from '@tanstack/react-router/ssr/client'
import { getSerovalPlugins } from '@tanstack/react-start'

import { AppError } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { appErrorAdapter } from '@/features/error/lib/appErrorAdapter'
import { startInstance } from '@/start'

// Start keeps its request context in this global storage; running inside it reaches Start's own plugin order.
const startStorage = (globalThis as Record<symbol, unknown>)[
  Symbol.for('tanstack-start:start-storage-context')
] as AsyncLocalStorage<unknown>

describe('startInstance', () => {
  it('registers the AppError adapter ahead of the router ShallowErrorPlugin', async () => {
    const startOptions = await startInstance.getOptions()
    const plugins = startStorage.run({ startOptions }, () =>
      getSerovalPlugins(defaultSerovalPlugins)
    )
    const firstMatch = (value: unknown) =>
      plugins.find((plugin) => plugin.test(value))?.tag

    expect(startOptions.serializationAdapters).toContain(appErrorAdapter)
    expect(firstMatch(new AppError('BAD_REQUEST'))).toBe('$TSR/t/AppError')
    expect(firstMatch(new Error('x'))).toBe('$TSR/Error')
  })
})

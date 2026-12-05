import {
  isServer,
  MutationCache,
  QueryCache,
  QueryClient
} from '@tanstack/react-query'

import { mapToAppError } from '@/features/error/lib/mapToAppError'
import { showError } from '@/features/error/lib/showError'
import { captureError } from '@/features/error/utils/captureError'

declare module '@tanstack/react-query' {
  interface Register {
    // A mutation whose UI shows its own error (a dialog) skips the global display.
    mutationMeta: { inlineError?: boolean }
  }
}

const reportError = (error: unknown, { show = true } = {}) => {
  const appError = mapToAppError(error)
  captureError(appError)
  if (show) showError(appError)
}

const shouldRetry = (failureCount: number, error: unknown) =>
  !isServer && failureCount < 1 && mapToAppError(error).status >= 500

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry }
    },
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.state.data !== undefined) reportError(error)
      }
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) =>
        reportError(error, { show: !mutation.meta?.inlineError })
    })
  })

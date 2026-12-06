import {
  isServer,
  MutationCache,
  QueryCache,
  QueryClient
} from '@tanstack/react-query'

import { mapToAppError } from '@/features/error/lib/mapToAppError'
import { showError } from '@/features/error/lib/showError'
// Queries and mutations call server functions, which already reported any 5xx to Sentry: only show it here.
const reportError = (error: unknown, { show = true } = {}) => {
  if (show) showError(mapToAppError(error))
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

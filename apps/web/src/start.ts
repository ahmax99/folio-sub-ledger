import { createStart } from '@tanstack/react-start'

import {
  sentryGlobalFunctionMiddleware,
  sentryGlobalRequestMiddleware
} from '@sentry/tanstackstart-react'

import { routeGuardMiddleware } from '@/features/auth/middleware/routeGuard'
import {
  requestMetricsMiddleware,
  serverFnNameMiddleware
} from '@/lib/requestMetrics'
import { serializationAdapters } from '@/lib/serializationAdapters'

export const startInstance = createStart(() => ({
  serializationAdapters,
  requestMiddleware: [
    sentryGlobalRequestMiddleware,
    requestMetricsMiddleware,
    routeGuardMiddleware
  ],
  functionMiddleware: [sentryGlobalFunctionMiddleware, serverFnNameMiddleware]
}))

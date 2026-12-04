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

export const startInstance = createStart(() => ({
  requestMiddleware: [
    sentryGlobalRequestMiddleware,
    requestMetricsMiddleware,
    routeGuardMiddleware
  ],
  functionMiddleware: [sentryGlobalFunctionMiddleware, serverFnNameMiddleware]
}))

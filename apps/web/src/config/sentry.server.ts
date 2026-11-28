import type { init } from '@sentry/tanstackstart-react'

import { env } from '@/config/env.server'

export const sentryServerOptions: Parameters<typeof init>[0] = {
  dsn: env.SENTRY_DSN,
  enabled: env.NODE_ENV === 'production',
  tracesSampleRate: 1
}

import type { BunOptions } from '@sentry/bun'

import { env } from '@/config/env.js'

export const sentryOptions: BunOptions = {
  dsn: env.SENTRY_DSN,
  enabled: process.env.NODE_ENV === 'production',
  tracesSampleRate: 1
}

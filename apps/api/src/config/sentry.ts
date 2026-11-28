import type { BunOptions } from '@sentry/bun'
import { sentryOptions as sharedSentryOptions } from '@shared/config'

import { env } from '@/config/env.js'

// The shared options (scrubbing, environment, release, sampling), on in production only.
export const sentryOptions: BunOptions = {
  ...sharedSentryOptions({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT,
    release: env.SENTRY_RELEASE,
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE
  }),
  enabled: env.NODE_ENV === 'production'
}

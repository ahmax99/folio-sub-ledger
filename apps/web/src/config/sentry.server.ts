import type { init } from '@sentry/tanstackstart-react'
import { sentryOptions } from '@shared/config'

import { env } from '@/config/env.server'
import { sentryRuntimeConfig } from '@/features/error/server/sentryConfig.server'

// The shared options (scrubbing, environment, release, sampling), on in production only.
export const sentryServerOptions: Parameters<typeof init>[0] = {
  ...sentryOptions(sentryRuntimeConfig()),
  enabled: env.NODE_ENV === 'production'
}

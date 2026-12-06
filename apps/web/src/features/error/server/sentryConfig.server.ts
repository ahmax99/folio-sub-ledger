import type { init } from '@sentry/tanstackstart-react'
import { type SentryRuntimeConfig, sentryOptions } from '@shared/config'

import { env } from '@/config/env.server'
import { scrubSentryEvent } from '@/features/invitations/utils/scrubInvitationToken'

// One source for the BFF's own Sentry and for the browser's, which reads it through /api/config.
export const sentryRuntimeConfig = (): SentryRuntimeConfig => ({
  dsn: env.SENTRY_DSN,
  environment: env.SENTRY_ENVIRONMENT,
  release: env.SENTRY_RELEASE,
  tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE
})

const options = sentryOptions(sentryRuntimeConfig())

// The BFF's own Sentry: the shared options (scrubbing, environment, release, sampling), on in production only.
export const sentryServerOptions: Parameters<typeof init>[0] = {
  ...options,
  enabled: env.NODE_ENV === 'production',
  // Defence in depth: the invitation token is never in a server URL by design.
  beforeSend: (event) => scrubSentryEvent(options.beforeSend(event)),
  beforeSendTransaction: scrubSentryEvent
}

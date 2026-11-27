import * as Sentry from '@sentry/tanstackstart-react'
import { sentryOptions } from '@shared/config'

import { env } from '@/config/env.server'
import { logger } from '@/config/logger.server'
import { scrubSentryEvent } from '@/features/invitations/utils/scrubInvitationToken'
import { sentryRuntimeConfig } from '@/features/error/server/sentryConfig.server'

const options = sentryOptions(sentryRuntimeConfig())

Sentry.init({
  ...options,
  enabled: env.NODE_ENV === 'production',
  // Defence in depth: the token is never in a server URL by design.
  beforeSend: (event) => scrubSentryEvent(options.beforeSend(event)),
  beforeSendTransaction: (event) =>
    scrubSentryEvent(options.beforeSendTransaction(event))
})

logger.info('Server logger initialised')

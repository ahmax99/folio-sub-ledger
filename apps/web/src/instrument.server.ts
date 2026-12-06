import * as Sentry from '@sentry/tanstackstart-react'

import { env } from '@/config/env.server'
import { logger } from '@/config/logger.server'
import { scrubSentryEvent } from '@/features/invitations/utils/scrubInvitationToken'

Sentry.init({
  dsn: env.SENTRY_DSN,
  enabled: env.NODE_ENV === 'production',
  tracesSampleRate: 1,
  // Defence in depth: the token is never in a server URL by design.
  beforeSend: scrubSentryEvent,
  beforeSendTransaction: scrubSentryEvent
})

logger.info('Server logger initialised')

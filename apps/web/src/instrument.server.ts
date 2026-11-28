import * as Sentry from '@sentry/tanstackstart-react'

import { logger } from '@/config/logger.server'
import { sentryServerOptions } from '@/config/sentry.server'

Sentry.init(sentryServerOptions)

logger.info('Server logger initialised')

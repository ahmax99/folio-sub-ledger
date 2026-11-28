import * as Sentry from '@sentry/bun'

import { sentryOptions } from '@/config/sentry.js'

Sentry.init(sentryOptions)

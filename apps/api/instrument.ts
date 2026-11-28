import * as Sentry from '@sentry/bun'

import { sentryOptions } from './src/config/sentry.js'

Sentry.init(sentryOptions)

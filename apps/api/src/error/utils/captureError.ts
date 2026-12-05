import * as Sentry from '@sentry/bun'

export const captureError = (error: Error, context?: Record<string, string>) =>
  Sentry.captureException(error, context && { extra: context })

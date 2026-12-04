import * as Sentry from '@sentry/tanstackstart-react'
import { type SentryRuntimeConfig, sentryOptions } from '@shared/config'

// Starts after /api/config answers, not first, so one image serves every environment; errors before that are lost.
fetch('/api/config')
  .then((response) => {
    if (!response.ok) throw new Error(`/api/config ${response.status}`)
    return response.json()
  })
  .then(({ sentry }: { sentry: SentryRuntimeConfig }) => {
    if (!sentry.dsn) return

    Sentry.init({
      ...sentryOptions(sentry),
      // Pages show member names and emails; a replay must never record them.
      integrations: [
        Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true })
      ],
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1
    })
  })
  .catch(() => {
    // Never let telemetry setup crash the app.
  })

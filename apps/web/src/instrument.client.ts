import * as Sentry from '@sentry/tanstackstart-react'
import { type SentryRuntimeConfig, sentryOptions } from '@shared/config'

import {
  scrubBreadcrumb,
  scrubSentryEvent
} from '@/features/invitations/utils/scrubInvitationToken'

// Starts after /api/config answers, not first, so one image serves every environment; errors before that are lost.
fetch('/api/config')
  .then((response) => {
    if (!response.ok) throw new Error(`/api/config ${response.status}`)
    return response.json()
  })
  .then(({ sentry }: { sentry: SentryRuntimeConfig }) => {
    if (!sentry.dsn) return

    const options = sentryOptions(sentry)

    Sentry.init({
      ...options,
      // Pages show member names and emails; a replay must never record them.
      integrations: [
        Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true })
      ],
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1,
      // Replays mask text, not URLs: keep the invitation secret out of every URL field.
      beforeSend: (event) => scrubSentryEvent(options.beforeSend(event)),
      beforeSendTransaction: (event) =>
        scrubSentryEvent(options.beforeSendTransaction(event)),
      beforeBreadcrumb: scrubBreadcrumb
    })
  })
  .catch(() => {
    // Never let telemetry setup crash the app.
  })

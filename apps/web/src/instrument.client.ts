import * as Sentry from '@sentry/tanstackstart-react'

import {
  scrubBreadcrumb,
  scrubSentryEvent
} from '@/features/invitations/utils/scrubInvitationToken'

fetch('/api/config')
  .then((response) => {
    if (!response.ok) throw new Error(`/api/config ${response.status}`)
    return response.json()
  })
  .then(({ sentryDsn }: { sentryDsn: string }) => {
    if (!sentryDsn) return

    Sentry.init({
      dsn: sentryDsn,
      // Pages show member names and emails; a replay must never record them.
      integrations: [
        Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true })
      ],
      tracesSampleRate: import.meta.env.DEV ? 1 : 0.1,
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1,
      // Replays mask text, not URLs: keep the invitation secret out of every URL field.
      beforeSend: scrubSentryEvent,
      beforeSendTransaction: scrubSentryEvent,
      beforeBreadcrumb: scrubBreadcrumb
    })
  })
  .catch(() => {
    // Never let telemetry setup crash the app.
  })

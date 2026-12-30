import './instrument.server'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'

import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'

import { markInitialized } from '@/config/metrics.server'
import { withRequestContext } from '@/lib/requestContext.server'

export default createServerEntry(
  wrapFetchWithSentry({
    fetch: (request, opts: Parameters<typeof handler.fetch>[1]) =>
      withRequestContext(request, async (request) =>
        handler.fetch(request, opts)
      )
  })
)

markInitialized()

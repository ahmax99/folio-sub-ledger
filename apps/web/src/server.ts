import './instrument.server'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'

import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'

import { markInitialized } from '@/config/metrics.server'

export default createServerEntry(
  wrapFetchWithSentry({ fetch: (request: Request) => handler.fetch(request) })
)

markInitialized()

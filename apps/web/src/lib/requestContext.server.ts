import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

import * as Sentry from '@sentry/tanstackstart-react'
import { REQUEST_ID_HEADER, RequestModel } from '@shared/config'

// serverFnName is for the metrics line; the logger gets the request id only.
type RequestContext = { requestId: string; serverFnName?: string }

const storage = new AsyncLocalStorage<RequestContext>()

// CloudFront's id is already in its access logs, so reusing it joins those to ours; a malformed value is replaced, never logged.
const requestIdFor = (request: Request) => {
  const cloudFrontId = RequestModel.requestId.safeParse(
    request.headers.get('x-amz-cf-id')
  )

  return cloudFrontId.success ? cloudFrontId.data : randomUUID()
}

/** The current request's id, for the logger and the metrics lines; empty outside a request. */
// A new object, because pino's mixin merge writes the log object's fields into what the mixin returns.
export const currentRequestContext = (): { requestId?: string } => {
  const context = storage.getStore()

  return context ? { requestId: context.requestId } : {}
}

/** Records the server function this request runs. The outermost call wins; outside a request there is nowhere to write. */
// Start gives a request middleware no server function name, so the function middleware writes it here.
export const noteServerFn = (name: string) => {
  const context = storage.getStore()
  if (context) context.serverFnName ??= name
}

/** The server function this request ran, if any. */
export const currentServerFn = () => storage.getStore()?.serverFnName

/** Runs one incoming request with its request id in scope, and echoes the id on the response. */
export const withRequestContext = async (
  request: Request,
  handle: (request: Request) => Promise<Response>
) => {
  const requestId = requestIdFor(request)
  Sentry.setTag('requestId', requestId)
  const response = await storage.run({ requestId }, () => handle(request))

  // A copy, because some responses (Response.redirect) have immutable headers.
  const headers = new Headers(response.headers)
  headers.set(REQUEST_ID_HEADER, requestId)

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  })
}

/** ky hook: forwards the request id and the Sentry trace to the backend. Must run before signingHook, so SigV4 signs these headers. */
export const forwardRequestContext = ({ request }: { request: Request }) => {
  const { requestId } = currentRequestContext()
  if (requestId) request.headers.set(REQUEST_ID_HEADER, requestId)

  for (const [name, value] of Object.entries<string | undefined>({
    ...Sentry.getTraceData()
  }))
    if (value) request.headers.set(name, value)
}

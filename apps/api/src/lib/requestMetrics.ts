import {
  ERROR_DEFINITIONS,
  type ErrorClass,
  type ErrorCode,
  ROUTE_PLACEHOLDER
} from '@shared/config'
import { Elysia, StatusMap } from 'elysia'

import { emitMetrics, initDurationMs, takeColdStart } from '@/config/metrics.js'
import { AppError } from '@/error/lib/AppError.js'

const startedAt = new WeakMap<Request, number>()
const finalStatus = new WeakMap<Request, number>()
const unmatched = new WeakSet<Request>()

const CODE_BY_STATUS = new Map(
  (Object.entries(ERROR_DEFINITIONS) as [ErrorCode, { status: number }][]).map(
    ([code, { status }]) => [status, code]
  )
)

const statusOf = (responseValue: unknown, status: unknown) => {
  if (responseValue instanceof Response) return responseValue.status
  if (typeof status === 'number') return status
  if (typeof status === 'string' && status in StatusMap)
    return StatusMap[status as keyof typeof StatusMap]
  return 200
}

// Only the class leaves this function, so an error message or a field value can never become a label.
// It reads the status because the auth macro returns a 401 instead of throwing one.
const errorClassOf = (
  error: unknown,
  status: number
): ErrorClass | undefined => {
  if (status < 400) return undefined
  if (error instanceof AppError) return error.code
  const code = CODE_BY_STATUS.get(status)
  if (code && status < 500) return code
  return status >= 500 ? 'unhandled' : undefined
}

// The organization comes from the member the server resolved, never from the request.
const orgIdOf = (context: object) => {
  if (!('member' in context)) return undefined
  const { member } = context
  return typeof member === 'object' &&
    member !== null &&
    'orgId' in member &&
    typeof member.orgId === 'string'
    ? member.orgId
    : undefined
}

// Reads only the method, the matched route template and the response: never the URL, params, query, body or headers.
// No onError hook: registering one makes Elysia drop the final response from onAfterResponse.
export const requestMetrics = new Elysia({ name: 'request-metrics' })
  .onRequest(({ request }) => {
    startedAt.set(request, performance.now())
  })
  // On an error path onAfterResponse sees a stale status; mapResponse sees the final Response.
  .mapResponse({ as: 'global' }, ({ request, response, set }) => {
    finalStatus.set(request, statusOf(response, set.status))
  })
  .onAfterResponse({ as: 'global' }, (context) => {
    const { request, route, responseValue, set } = context
    const status =
      finalStatus.get(request) ?? statusOf(responseValue, set.status)
    const durationMs =
      Math.round((performance.now() - (startedAt.get(request) ?? 0)) * 100) /
      100
    const isColdStart = takeColdStart()
    const initDuration = isColdStart ? initDurationMs() : undefined

    emitMetrics(
      {
        requestDuration: durationMs,
        requestErrors: status >= 500 ? 1 : 0,
        coldStart: isColdStart,
        ...(initDuration !== undefined && { initDuration })
      },
      {
        'http.route': unmatched.has(request)
          ? ROUTE_PLACEHOLDER
          : route || ROUTE_PLACEHOLDER,
        'http.request.method': request.method,
        'http.response.status_code': status,
        durationMs,
        'error.type': errorClassOf(
          'error' in context ? context.error : undefined,
          status
        ),
        orgId: orgIdOf(context)
      }
    )
  })
  // Elysia runs onAfterResponse for an unmatched path only when the app has no onError hook, and ours always has.
  // A catch-all makes the path a matched route (the router tries it last) with the default 404 body.
  // It must come after the hooks above, because a hook applies only to routes registered after it.
  .all(
    '/*',
    ({ request }) => {
      unmatched.add(request)
      return new Response('NOT_FOUND', { status: 404 })
    },
    { detail: { hide: true } }
  )

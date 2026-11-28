import { createMiddleware } from '@tanstack/react-start'

import { PAGE_ROUTE, ROUTE_PLACEHOLDER } from '@shared/config'

import {
  emitMetrics,
  initDurationMs,
  takeColdStart
} from '@/config/metrics.server'
import { SERVER_ROUTES } from '@/lib/routes'
import {
  noteServerFn,
  runWithServerFnHolder,
  type ServerFnHolder
} from '@/lib/serverFnName.server'

const serverRoutes = new Set<string>(Object.values(SERVER_ROUTES))

// Names the route from a declared list only, never from the URL: a path with an id in it must not become a label.
const routeOf = (
  handlerType: 'serverFn' | 'router',
  pathname: string,
  serverFnName: string | undefined
) => {
  if (handlerType === 'serverFn') return serverFnName ?? ROUTE_PLACEHOLDER
  if (serverRoutes.has(pathname)) return pathname
  return pathname.startsWith('/api/') ? ROUTE_PLACEHOLDER : PAGE_ROUTE
}

// Reads only the method, the status and a declared route name: never the query, headers, cookies or body.
export const requestMetricsMiddleware = createMiddleware({
  type: 'request'
}).server(async ({ next, pathname, handlerType, request }) => {
  const start = performance.now()
  const called: ServerFnHolder = {}
  // A throw skips the assignment below, so it is recorded as a 500, and the finally block lets it continue.
  let status = 500

  try {
    const result = await runWithServerFnHolder(called, next)
    status = result.response.status
    return result
  } finally {
    const durationMs = Math.round((performance.now() - start) * 100) / 100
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
        'http.route': routeOf(handlerType, pathname, called.name),
        'http.request.method': request.method,
        'http.response.status_code': status,
        durationMs,
        'error.type': status >= 500 ? 'unhandled' : undefined
      }
    )
  }
})

// Runs inside the request, so it can tell the request middleware which server function was called.
export const serverFnNameMiddleware = createMiddleware({
  type: 'function'
}).server(({ next, serverFnMeta }) => {
  noteServerFn(serverFnMeta.name)
  return next()
})

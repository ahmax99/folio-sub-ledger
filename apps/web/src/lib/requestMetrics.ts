import { createMiddleware } from '@tanstack/react-start'

import { elapsedMs, PAGE_ROUTE, ROUTE_PLACEHOLDER } from '@shared/config'

import { emitRequest } from '@/config/metrics.server'
import { currentServerFn, noteServerFn } from '@/lib/requestContext.server'
import { SERVER_ROUTES } from '@/lib/routes'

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
// It runs inside server.ts's withRequestContext, which holds the request id and the server function name.
export const requestMetricsMiddleware = createMiddleware({
  type: 'request'
}).server(async ({ next, pathname, handlerType, request }) => {
  const start = performance.now()
  // A throw skips the assignment below, so it is recorded as a 500, and the finally block lets it continue.
  let status = 500

  try {
    const result = await next()
    status = result.response.status

    return result
  } finally {
    emitRequest({
      'http.route': routeOf(handlerType, pathname, currentServerFn()),
      'http.request.method': request.method,
      'http.response.status_code': status,
      durationMs: elapsedMs(start),
      'error.type': status >= 500 ? 'unhandled' : undefined
    })
  }
})

// Runs inside the request, so it can tell the request middleware which server function was called.
export const serverFnNameMiddleware = createMiddleware({
  type: 'function'
}).server(({ next, serverFnMeta }) => {
  noteServerFn(serverFnMeta.name)

  return next()
})

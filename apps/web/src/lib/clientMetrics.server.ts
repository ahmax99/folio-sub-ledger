import { ROUTE_PLACEHOLDER } from '@shared/config'

import { emitMetrics } from '@/config/metrics.server'

interface CallOptions {
  options: { context: Record<string, unknown> }
}

// Keyed by ky's per-call context: signingHook replaces the Request, but the context stays the same object.
const startedAt = new WeakMap<object, number>()

// Runs before each attempt, and again before each retry, so a retry's backoff wait is not counted.
export const recordClientStart = ({ options }: CallOptions) => {
  startedAt.set(options.context, performance.now())
}

// Reads the call site's declared route template and never request.url, so a path id or query cannot reach a line.
export const recordClientResponse = ({
  request,
  options,
  response
}: CallOptions & { request: Request; response: Response }) => {
  const start = startedAt.get(options.context)
  if (start === undefined) return

  const durationMs = Math.round((performance.now() - start) * 100) / 100
  const { route } = options.context

  emitMetrics(
    { clientRequestDuration: durationMs },
    {
      'url.template': typeof route === 'string' ? route : ROUTE_PLACEHOLDER,
      'http.request.method': request.method,
      'http.response.status_code': response.status,
      durationMs
    }
  )
}

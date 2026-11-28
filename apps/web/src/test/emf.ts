import type { TelemetryRecord } from '@shared/config'

type Metrics = typeof import('@/config/metrics.server')

const written: string[] = []

// Swaps the stdout writer for a buffer; the real serialisation still runs, so a leaked field would show here.
export const withEmfCapture = (actual: Metrics): Metrics => ({
  ...actual,
  emitMetrics: actual.createEmitter({
    write: (line: string) => written.push(line)
  })
})

export const clearEmf = () => {
  written.length = 0
}

const parsed = () =>
  written.map((line): TelemetryRecord => JSON.parse(line) as TelemetryRecord)

export const captureEmf = () => ({
  raw: () => [...written],
  lines: parsed,
  // One per request; a backend-call line carries a url.template and no http.route.
  requests: () => parsed().filter((line) => line['http.route'] !== undefined)
})

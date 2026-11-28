import type { TelemetryRecord } from '@shared/config'

type Metrics = typeof import('@/config/metrics.js')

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
  // One per request; the database lines a request also writes carry no route.
  requests: () => parsed().filter((line) => line['http.route'] !== undefined)
})

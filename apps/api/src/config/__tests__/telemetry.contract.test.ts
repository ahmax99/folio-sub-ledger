import {
  BILLED_METRICS,
  buildEmfRecord,
  ERROR_CLASSES,
  ERROR_DEFINITIONS,
  MAX_BILLED_COMBINATIONS,
  METRIC_DIMENSIONS,
  METRICS,
  TelemetryModel
} from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

const validRecord = () =>
  buildEmfRecord({
    namespace: 'folio-test',
    service: 'api',
    environment: 'dev',
    metrics: { requestDuration: 12, requestErrors: 0 },
    properties: {
      'faas.instance': crypto.randomUUID(),
      'faas.version': '7',
      'http.route': '/api/v1/users/:id',
      'http.request.method': 'GET',
      'http.response.status_code': 200,
      durationMs: 12
    }
  })

describe('telemetry contract', () => {
  it('keeps billed metric × dimension combinations at or under the cap', () => {
    const combinations = Object.values(BILLED_METRICS).reduce(
      (sum, metrics) => sum + metrics.length * METRIC_DIMENSIONS.length,
      0
    )

    expect(combinations).toBe(10)
    expect(combinations).toBeLessThanOrEqual(MAX_BILLED_COMBINATIONS)
  })

  it('never names a request-derived key as a dimension', () => {
    const dimensions = METRIC_DIMENSIONS.flat()

    for (const key of [
      'orgId',
      'http.route',
      'userId',
      'http.response.status_code'
    ])
      expect(dimensions).not.toContain(key)
  })

  it('builds a record that parses and lists only the metrics passed', () => {
    const record = validRecord()

    expect(TelemetryModel.record.safeParse(record).success).toBe(true)
    expect(
      record._aws.CloudWatchMetrics[0]?.Metrics.map(({ Name }) => Name)
    ).toEqual([METRICS.requestDuration.name, METRICS.requestErrors.name])
    expect(record).not.toHaveProperty(METRICS.coldStart.name)
    expect(record._aws.CloudWatchMetrics[0]?.Dimensions).toEqual([
      ['service', 'environment']
    ])
  })

  it.each(['userId', 'email', 'url', 'level', 'msg'])(
    'rejects an unknown key (%s)',
    (key) => {
      expect(
        TelemetryModel.record.safeParse({ ...validRecord(), [key]: 'x' })
          .success
      ).toBe(false)
    }
  )

  it('rejects a free-text error type', () => {
    expect(
      TelemetryModel.record.safeParse({
        ...validRecord(),
        'error.type': 'duplicate key value violates unique constraint'
      }).success
    ).toBe(false)
  })

  it('uses every ErrorCode plus unhandled as the error classes', () => {
    expect([...ERROR_CLASSES]).toEqual([
      ...Object.keys(ERROR_DEFINITIONS),
      'unhandled'
    ])
  })
})

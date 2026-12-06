import { describe, expect, it } from 'vite-plus/test'

import {
  createServiceMetrics,
  elapsedMs,
  TelemetryModel
} from '../telemetry.model.js'

const service = ({
  provisioned = false,
  requestId
}: { provisioned?: boolean; requestId?: string } = {}) => {
  const lines: Record<string, unknown>[] = []
  const metrics = createServiceMetrics({
    service: 'api',
    namespace: 'folio-test',
    environment: 'test',
    destination: { write: (line) => lines.push(JSON.parse(line)) },
    version: 'local',
    provisioned,
    currentRequestId: () => requestId
  })

  return { ...metrics, lines }
}

const request = (status = 200) => ({
  'http.route': '/api/v1/users/:id',
  'http.request.method': 'GET',
  'http.response.status_code': status,
  durationMs: 12.5
})

describe('emitRequest', () => {
  it('writes one line on the contract, with the duration as metric and property', () => {
    const { emitRequest, lines } = service()

    emitRequest(request())

    expect(lines).toHaveLength(1)
    expect(TelemetryModel.record.safeParse(lines[0]).success).toBe(true)
    expect(lines[0]).toMatchObject({
      'http.server.request.duration': 12.5,
      durationMs: 12.5,
      'http.server.request.errors': 0
    })
  })

  it('counts a 5xx as an error and a 4xx as none', () => {
    const { emitRequest, lines } = service()

    emitRequest(request(503))
    emitRequest(request(404))

    expect(lines.map((line) => line['http.server.request.errors'])).toEqual([
      1, 0
    ])
  })

  it('marks only the first request as a cold start, with the init duration', () => {
    const { emitRequest, markInitialized, lines } = service()
    markInitialized()

    emitRequest(request())
    emitRequest(request())
    emitRequest(request())

    expect(lines.map((line) => line['faas.coldstart'])).toEqual([1, 0, 0])
    expect(lines[0]?.['faas.init_duration']).toBeGreaterThanOrEqual(0)
    expect(lines[1]).not.toHaveProperty('faas.init_duration')
  })

  it('leaves the init duration out until markInitialized runs', () => {
    const { emitRequest, lines } = service()

    emitRequest(request())

    expect(lines[0]?.['faas.coldstart']).toBe(1)
    expect(lines[0]).not.toHaveProperty('faas.init_duration')
  })

  it('never marks a cold start under provisioned concurrency', () => {
    const { emitRequest, markInitialized, lines } = service({
      provisioned: true
    })
    markInitialized()

    emitRequest(request())

    expect(lines[0]?.['faas.coldstart']).toBe(0)
    expect(lines[0]).not.toHaveProperty('faas.init_duration')
  })

  it('shares one cold start between the real and a captured emitter', () => {
    const { createEmitter, emitRequest, lines } = service()
    const captured: string[] = []

    createEmitter({ write: (line) => captured.push(line) }).emitRequest(
      request()
    )
    emitRequest(request())

    expect(JSON.parse(captured[0]!)['faas.coldstart']).toBe(1)
    expect(lines[0]?.['faas.coldstart']).toBe(0)
  })
})

describe('request id', () => {
  it('puts the current request id on every line', () => {
    const { emitMetrics, emitRequest, lines } = service({
      requestId: 'req-123'
    })

    emitRequest(request())
    emitMetrics({ dbOperationDuration: 3 }, { 'db.operation.name': 'findMany' })

    expect(lines.map((line) => line.requestId)).toEqual(['req-123', 'req-123'])
  })

  it('prefers a request id the caller passes', () => {
    const { emitRequest, lines } = service({ requestId: 'from-store' })

    emitRequest({ ...request(), requestId: 'from-request' })

    expect(lines[0]?.requestId).toBe('from-request')
  })

  it('writes no request id outside a request', () => {
    const { emitRequest, lines } = service()

    emitRequest(request())

    expect(lines[0]).not.toHaveProperty('requestId')
  })
})

describe('elapsedMs', () => {
  it('is non-negative and has at most two decimals', () => {
    const value = elapsedMs(performance.now() - 1.23456)

    expect(value).toBeGreaterThanOrEqual(1.23)
    expect(Math.round(value * 100) / 100).toBe(value)
  })
})

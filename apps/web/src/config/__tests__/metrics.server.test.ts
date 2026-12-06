import { TelemetryModel } from '@shared/config'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { createEmitter } from '@/config/metrics.server'

const sink = () => {
  const lines: string[] = []
  const { emitMetrics: emit } = createEmitter({
    write: (line: string) => lines.push(line)
  })

  return { emit, lines }
}

const freshMetrics = async () => {
  vi.resetModules()

  return import('@/config/metrics.server')
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('emitMetrics', () => {
  it('writes one JSON line whose keys are all on the contract allowlist', () => {
    const { emit, lines } = sink()

    emit({ requestDuration: 12 }, { 'http.route': '/api/v1/users/:id' })

    expect(lines).toHaveLength(1)
    const line = JSON.parse(lines[0]!)
    expect(TelemetryModel.record.safeParse(line).success).toBe(true)
    for (const key of ['level', 'time', 'pid', 'hostname', 'msg'])
      expect(line).not.toHaveProperty(key)
  })

  it('never throws when the destination fails', () => {
    const { emitMetrics: emit } = createEmitter({
      write: () => {
        throw new Error('EAGAIN')
      }
    })

    expect(() => emit({ requestDuration: 1 }, {})).not.toThrow()
  })

  it('keeps one constant uuid instance id for the whole process', () => {
    const { emit, lines } = sink()

    emit({ requestDuration: 1 }, {})
    emit({ requestDuration: 2 }, {})

    const [first, second] = lines.map((line) => JSON.parse(line))
    expect(first['faas.instance']).toMatch(/^[0-9a-f-]{36}$/)
    expect(second['faas.instance']).toBe(first['faas.instance'])
  })
})

// The cold-start rules are tested in @shared/config; this checks that the Lambda environment reaches them.
describe('cold start', () => {
  const coldStarts = async () => {
    const { createEmitter: fresh } = await freshMetrics()
    const lines: string[] = []
    const { emitRequest } = fresh({ write: (line: string) => lines.push(line) })
    const line = {
      'http.route': '/',
      'http.request.method': 'GET',
      'http.response.status_code': 200,
      durationMs: 1
    }
    emitRequest(line)
    emitRequest(line)

    return lines.map((text) => JSON.parse(text)['faas.coldstart'])
  }

  it('marks the first request of an on-demand process', async () => {
    expect(await coldStarts()).toEqual([1, 0])
  })

  it('marks none under provisioned concurrency', async () => {
    vi.stubEnv('AWS_LAMBDA_INITIALIZATION_TYPE', 'provisioned-concurrency')

    expect(await coldStarts()).toEqual([0, 0])
  })
})

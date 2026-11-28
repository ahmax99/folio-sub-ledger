import { TelemetryModel } from '@shared/config'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createEmitter } from '@/config/metrics.server'

const sink = () => {
  const lines: string[] = []
  const emit = createEmitter({ write: (line: string) => lines.push(line) })
  return { emit, lines }
}

const freshMetrics = async () => {
  vi.resetModules()
  return import('@/config/metrics.server')
}

afterEach(() => vi.resetModules())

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
    const emit = createEmitter({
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

describe('takeColdStart', () => {
  it('returns 1 once, then 0', async () => {
    const { takeColdStart } = await freshMetrics()

    expect([takeColdStart(), takeColdStart(), takeColdStart()]).toEqual([
      1, 0, 0
    ])
  })

  it('returns 0 under provisioned concurrency', async () => {
    vi.stubEnv('AWS_LAMBDA_INITIALIZATION_TYPE', 'provisioned-concurrency')
    const { takeColdStart } = await freshMetrics()

    expect(takeColdStart()).toBe(0)
  })
})

describe('initDurationMs', () => {
  it('is empty until markInitialized runs, then constant', async () => {
    const { initDurationMs, markInitialized } = await freshMetrics()

    expect(initDurationMs()).toBeUndefined()
    markInitialized()
    const first = initDurationMs()
    markInitialized()

    expect(first).toBeGreaterThanOrEqual(0)
    expect(initDurationMs()).toBe(first)
  })
})

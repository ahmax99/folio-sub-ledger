import { describe, expect, it } from 'vite-plus/test'

import { formatDate } from '../formatDate'

describe('formatDate', () => {
  it('formats an ISO timestamp as D Mon YYYY', () => {
    expect(formatDate('2026-12-05T10:00:00.000Z')).toBe('5 Dec 2026')
  })

  it('uses UTC, not the local zone', () => {
    expect(formatDate('2026-12-05T23:30:00.000Z')).toBe('5 Dec 2026')
    expect(formatDate('2026-01-01T00:30:00+02:00')).toBe('31 Dec 2025')
  })
})

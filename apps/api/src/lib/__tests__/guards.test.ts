import { AppError } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { describe, expect, it } from 'vite-plus/test'

import { requireFound, requirePermission } from '@/lib/guards.js'

describe('requireFound', () => {
  it('gives NOT_FOUND with the message when the result is null', async () => {
    const result = await requireFound(okAsync(null), 'User not found')

    expect(result.isErr() && result.error.code).toBe('NOT_FOUND')
    expect(result.isErr() && result.error.message).toBe('User not found')
  })

  it('passes the record through when present', async () => {
    const record = { id: 'a' }
    const result = await requireFound(
      okAsync<typeof record | null, AppError>(record),
      'x'
    )

    expect(result.isOk() && result.value).toBe(record)
  })

  it('passes an upstream error through unchanged', async () => {
    const upstream = new AppError('INTERNAL_ERROR', 'db down')
    const result = await requireFound(errAsync(upstream), 'User not found')

    expect(result.isErr() && result.error).toBe(upstream)
  })
})

describe('requirePermission', () => {
  it('gives FORBIDDEN with the message when not allowed', async () => {
    const result = await requirePermission(false, 'Cannot list users')

    expect(result.isErr() && result.error.code).toBe('FORBIDDEN')
    expect(result.isErr() && result.error.message).toBe('Cannot list users')
  })

  it('passes when allowed', async () => {
    const result = await requirePermission(true, 'Cannot list users')

    expect(result.isOk()).toBe(true)
  })

  it('keeps the chained value when used inside andThen', async () => {
    const record = { id: 'a' }
    const result = await okAsync<typeof record, AppError>(record).andThen(
      (found) => requirePermission(true, 'Cannot read').map(() => found)
    )

    expect(result.isOk() && result.value).toBe(record)
  })
})

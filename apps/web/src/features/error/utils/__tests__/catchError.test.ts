import { AppError, ERROR_DEFINITIONS } from '@shared/config'
import { describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'

import { catchAsyncError, catchSyncError } from '../catchError'

vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

describe('catchSyncError', () => {
  it('returns the value or the mapped error without reporting', () => {
    expect(catchSyncError(() => JSON.parse('{"a":1}'))._unsafeUnwrap()).toEqual(
      {
        a: 1
      }
    )
    expect(
      catchSyncError(() => JSON.parse('{'))._unsafeUnwrapErr()
    ).toMatchObject({ code: 'INTERNAL_ERROR' })
    expect(captureError).not.toHaveBeenCalled()
  })
})

describe('catchAsyncError', () => {
  it('maps a rejection and reports it as a 5xx', async () => {
    const result = await catchAsyncError(Promise.reject(new Error('boom')))

    expect(result._unsafeUnwrapErr()).toMatchObject({
      message: ERROR_DEFINITIONS.INTERNAL_ERROR.message,
      status: 500
    })
    expect(captureError).toHaveBeenCalledWith(result._unsafeUnwrapErr())
  })

  it('does not report a 4xx', async () => {
    const result = await catchAsyncError(
      Promise.reject(new AppError('BAD_REQUEST'))
    )

    expect(result._unsafeUnwrapErr()).toMatchObject({ status: 400 })
    expect(captureError).not.toHaveBeenCalled()
  })
})

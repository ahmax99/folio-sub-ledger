import { ForbiddenError } from '@casl/ability'
import { AppError, ERROR_DEFINITIONS } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { captureError } from '@/error/utils/captureError.js'
import { catchAsyncError, mapToAppError } from '@/error/utils/catchError.js'
import { getUserPermissions } from '@/modules/auth/permission.js'

describe('mapToAppError', () => {
  it('keeps an AppError as it is', () => {
    const error = new AppError('NOT_FOUND', 'Gone')

    expect(mapToAppError(error)).toBe(error)
  })

  it('maps a CASL ForbiddenError to FORBIDDEN', () => {
    const error = ForbiddenError.from(getUserPermissions()).setMessage('No')

    expect(mapToAppError(error)).toMatchObject({
      code: 'FORBIDDEN',
      message: 'No'
    })
  })

  // The thrown text can quote SQL and client names: it goes to Sentry as the cause, never to the caller.
  it.each([
    ['an Error', new Error('refused Jane Doe'), 'refused Jane Doe'],
    ['a string', 'refused Jane Doe', 'refused Jane Doe'],
    ['null', null, 'null'],
    ['an object', { reason: 'Jane Doe' }, '{"reason":"Jane Doe"}'],
    ['a number', 42, '42']
  ])(
    'maps %s to INTERNAL_ERROR with the generic message, keeping the original as the cause',
    (_, thrown, original) => {
      const error = mapToAppError(thrown)

      expect(error).toMatchObject({
        code: 'INTERNAL_ERROR',
        message: ERROR_DEFINITIONS.INTERNAL_ERROR.message
      })
      expect((error.cause as Error).message).toBe(original)
    }
  )

  it('keeps the original Error itself as the cause, for its stack', () => {
    const thrown = new Error('boom')

    expect(mapToAppError(thrown).cause).toBe(thrown)
  })
})

describe('catchAsyncError', () => {
  it('wraps a resolved value', async () => {
    const result = await catchAsyncError(Promise.resolve('ok'))

    expect(result._unsafeUnwrap()).toBe('ok')
    expect(captureError).not.toHaveBeenCalled()
  })

  it('maps a rejection and reports it', async () => {
    const result = await catchAsyncError(Promise.reject(new Error('boom')))

    expect(result._unsafeUnwrapErr()).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: ERROR_DEFINITIONS.INTERNAL_ERROR.message
    })
    expect(captureError).toHaveBeenCalledWith(result._unsafeUnwrapErr())
  })
})

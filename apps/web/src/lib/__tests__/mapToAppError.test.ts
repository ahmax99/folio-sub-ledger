import { createMongoAbility, ForbiddenError } from '@casl/ability'
import { AppError, ERROR_DEFINITIONS } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { respondWith, testClient } from '@/test/http'

import { mapToAppError } from '../mapToAppError'

const httpError = async (body: unknown, status: number) => {
  respondWith(body, status)

  return testClient.get('resource').catch((error: unknown) => error)
}

describe('mapToAppError', () => {
  it('keeps an AppError as it is', () => {
    const error = new AppError('NOT_FOUND')

    expect(mapToAppError(error)).toBe(error)
  })

  it('maps a CASL ForbiddenError to FORBIDDEN', () => {
    const error = ForbiddenError.from(createMongoAbility()).setMessage('No')

    expect(mapToAppError(error)).toMatchObject({
      code: 'FORBIDDEN',
      message: 'No'
    })
  })

  it('maps a backend error response to its code, message and fields', async () => {
    const error = await httpError(
      { error: { message: 'Invalid name', fields: { name: 'Required' } } },
      400
    )

    expect(mapToAppError(error)).toMatchObject({
      code: 'BAD_REQUEST',
      status: 400,
      message: 'Invalid name',
      fields: { name: 'Required' }
    })
  })

  it('maps an unknown status without a body to INTERNAL_ERROR', async () => {
    const error = await httpError('teapot', 418)

    expect(mapToAppError(error)).toMatchObject({ code: 'INTERNAL_ERROR' })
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

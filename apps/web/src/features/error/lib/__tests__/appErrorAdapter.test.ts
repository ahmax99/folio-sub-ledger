import { AppError, ERROR_DEFINITIONS, MEMBER_MESSAGES } from '@shared/config'
import { describe, expect, it } from 'vite-plus/test'

import { appErrorAdapter } from '../appErrorAdapter'

const { fromSerializable, test, toSerializable } = appErrorAdapter

const roundTrip = (error: AppError) => fromSerializable(toSerializable(error))

describe('appErrorAdapter', () => {
  it('round-trips an AppError with equal code, status, message and fields, and no cause', () => {
    const error = new AppError(
      'BAD_REQUEST',
      MEMBER_MESSAGES.lastOwner,
      { name: 'Required' },
      { cause: new Error('Jane Doe') }
    )

    const received = roundTrip(error)

    expect(received).toBeInstanceOf(AppError)
    expect(received).toMatchObject({
      code: 'BAD_REQUEST',
      status: 400,
      message: MEMBER_MESSAGES.lastOwner,
      fields: { name: 'Required' }
    })
    expect(received.cause).toBeUndefined()
  })

  it('keeps a backend message on an INTERNAL_ERROR', () => {
    const error = new AppError('INTERNAL_ERROR', MEMBER_MESSAGES.partialRemoval)

    expect(roundTrip(error)).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: MEMBER_MESSAGES.partialRemoval
    })
  })

  // Only what toErrorResponse sends, plus the code: the cause, stack and any other property stay on the server.
  it('serializes exactly code, message and fields', () => {
    const error = Object.assign(
      new AppError(
        'BAD_REQUEST',
        'Invalid',
        { name: 'Required' },
        { cause: new Error('refused Jane Doe') }
      ),
      { sql: 'SELECT secret' }
    )

    const serialized = toSerializable(error)

    expect(Object.keys(serialized).sort()).toEqual([
      'code',
      'fields',
      'message'
    ])
    const text = JSON.stringify(serialized)
    expect(text).not.toContain('Jane')
    expect(text).not.toContain('SELECT secret')
    expect(text).not.toContain('at ')
  })

  it('leaves fields out when undefined', () => {
    expect(
      Object.keys(toSerializable(new AppError('NOT_FOUND'))).sort()
    ).toEqual(['code', 'message'])
  })

  // Adapters also read client-to-server input, so the serialized form is untrusted.
  it.each(['TEAPOT', 'toString', '__proto__'])(
    'rebuilds the unknown code %s as INTERNAL_ERROR',
    (code) => {
      expect(fromSerializable({ code, message: 'x' })).toMatchObject({
        code: 'INTERNAL_ERROR',
        status: 500
      })
    }
  )

  it('rebuilds a code that is not a string as INTERNAL_ERROR', () => {
    const forged = { code: ['NOT_FOUND'], message: 'x' }

    expect(fromSerializable(forged as never)).toMatchObject({
      code: 'INTERNAL_ERROR',
      status: 500
    })
  })

  it('drops a non-string message and malformed fields', () => {
    const forged = { code: 'BAD_REQUEST', message: 42, fields: { a: 1 } }

    const received = fromSerializable(forged as never)

    expect(received).toBeInstanceOf(AppError)
    expect(received.message).toBe(ERROR_DEFINITIONS.BAD_REQUEST.message)
    expect(received.fields).toBeUndefined()
  })

  it('matches an AppError only', () => {
    expect(test(new AppError('NOT_FOUND'))).toBe(true)
    expect(test(new Error('x'))).toBe(false)
  })
})

import { describe, expect, it } from 'vite-plus/test'

import { ERROR_DEFINITIONS } from '../../constants/errorDefinition.js'
import {
  AppError,
  stringifyUnknownError,
  toErrorResponse
} from '../AppError.js'

describe('AppError', () => {
  it('takes its status and default message from ERROR_DEFINITIONS', () => {
    const error = new AppError('NOT_FOUND')

    expect(error.status).toBe(404)
    expect(error.code).toBe('NOT_FOUND')
    expect(error.message).toBe(ERROR_DEFINITIONS.NOT_FOUND.message)
  })

  it('keeps an explicit message, fields and cause', () => {
    const cause = new Error('root')
    const error = new AppError(
      'BAD_REQUEST',
      'Invalid request',
      { name: 'Required' },
      { cause }
    )

    expect(error.message).toBe('Invalid request')
    expect(error.fields).toEqual({ name: 'Required' })
    expect(error.cause).toBe(cause)
  })

  it('is an Error', () => {
    expect(new AppError('NOT_FOUND')).toBeInstanceOf(Error)
  })

  it('has no toResponse method', () => {
    expect('toResponse' in AppError.prototype).toBe(false)
  })
})

describe('stringifyUnknownError', () => {
  it.each([
    ['boom', 'boom'],
    [null, 'null'],
    [{ reason: 'boom' }, '{"reason":"boom"}'],
    [42, '42']
  ])('turns %j into %j', (value, message) => {
    expect(stringifyUnknownError(value)).toBe(message)
  })
})

describe('toErrorResponse', () => {
  it('renders a 400 with fields byte for byte', async () => {
    const response = toErrorResponse(
      new AppError('BAD_REQUEST', 'Invalid request', { name: 'Required' })
    )

    expect(response.status).toBe(400)
    expect(response.headers.get('content-type')).toMatch(/^application\/json/)
    expect(await response.text()).toBe(
      '{"error":{"message":"Invalid request","fields":{"name":"Required"}}}'
    )
  })

  it('omits fields when there are none', async () => {
    const response = toErrorResponse(new AppError('NOT_FOUND', 'Gone'))

    expect(response.status).toBe(404)
    expect(await response.text()).toBe('{"error":{"message":"Gone"}}')
  })
})

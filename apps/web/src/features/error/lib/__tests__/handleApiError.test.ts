import { AppError, ERROR_DEFINITIONS } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'
import { respondWith, testClient } from '@/test/http'
import { overServerFnWire } from '@/test/serverFnWire'

import { callApi, handleApiError } from '../handleApiError'

vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

describe('handleApiError', () => {
  it('returns the value of an Ok result', async () => {
    expect(await handleApiError(okAsync('value'))).toBe('value')
  })

  it('throws the error of an Err result', async () => {
    const error = new AppError('NOT_FOUND')

    await expect(handleApiError(errAsync(error))).rejects.toBe(error)
  })
})

describe('callApi', () => {
  it('returns the value the API call resolves with', async () => {
    respondWith({ id: 'u1' })

    expect(await callApi(testClient.get('resource').json())).toEqual({
      id: 'u1'
    })
  })

  it("rethrows a backend error as an AppError with the backend's status and fields", async () => {
    respondWith(
      { error: { message: 'Invalid name', fields: { name: 'Required' } } },
      400
    )

    const error = await callApi(testClient.get('resource').json()).catch(
      (thrown: unknown) => thrown
    )

    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({
      code: 'BAD_REQUEST',
      status: 400,
      message: 'Invalid name',
      fields: { name: 'Required' }
    })
  })

  it('an unexpected error reaches the browser as INTERNAL_ERROR without the thrown text', async () => {
    const thrown = new Error('refused Jane Doe -> Jane Smith')

    const error = await callApi(Promise.reject(thrown)).catch(
      (rejected: Error) => overServerFnWire(rejected)
    )

    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: ERROR_DEFINITIONS.INTERNAL_ERROR.message
    })
    expect(JSON.stringify({ message: error.message })).not.toContain('Jane')
    expect(vi.mocked(captureError)).toHaveBeenCalledWith(
      expect.objectContaining({ cause: thrown })
    )
  })
})

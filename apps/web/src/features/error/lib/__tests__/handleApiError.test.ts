import { AppError } from '@shared/config'
import { errAsync, okAsync } from 'neverthrow'
import { describe, expect, it, vi } from 'vite-plus/test'

import { respondWith, testClient } from '@/test/http'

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
})

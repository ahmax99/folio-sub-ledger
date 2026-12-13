import { describe, expect, it, vi } from 'vite-plus/test'

import { fetchMock, lastRequest, lastRoute, respondWith } from '@/test/http'

import { deleteUser, fetchPresignedUrl, updateUser } from '../account.server'

vi.mock('@/lib/serverApiClient.server', async () => {
  const { testClient } = await import('@/test/http')

  return { serverAuthApiClient: testClient }
})

describe('account server api', () => {
  it("updates the caller's profile with exactly one backend request", async () => {
    fetchMock.mockClear()
    respondWith({ id: 'u1', name: 'New' })

    await updateUser({ name: 'New' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(lastRequest().method).toBe('PUT')
    expect(lastRequest().url).toBe('http://api.test/users/me')
    expect(await lastRequest().json()).toEqual({ name: 'New' })
    expect(lastRoute()).toBe('/api/v1/users/me')
  })

  it("deletes the caller's account with exactly one backend request", async () => {
    fetchMock.mockClear()
    respondWith({ id: 'u1' })

    await deleteUser()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(lastRequest().method).toBe('DELETE')
    expect(lastRequest().url).toBe('http://api.test/users/me')
    expect(lastRoute()).toBe('/api/v1/users/me')
  })

  it('rejects when the backend refuses the update', async () => {
    respondWith({ error: { message: 'Forbidden' } }, 403)

    await expect(updateUser({ name: 'New' })).rejects.toThrow()
  })

  it('requests a presigned upload URL', async () => {
    respondWith({ presignedUrl: 'p', key: 'k' })

    expect(
      await fetchPresignedUrl({ filename: 'a.png', contentType: 'image/png' })
    ).toEqual({ presignedUrl: 'p', key: 'k' })
    expect(lastRequest().url).toBe(
      'http://api.test/users/presigned-url?filename=a.png&contentType=image%2Fpng'
    )
    expect(lastRoute()).toBe('/api/v1/users/presigned-url')
  })
})

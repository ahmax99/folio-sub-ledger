import { describe, expect, it, vi } from 'vite-plus/test'

import { lastRequest, lastRoute, respondWith } from '@/test/http'

import { listFirms, listFirmsWithIdToken } from '../user.server'

vi.mock('@/lib/serverApiClient.server', async () => {
  const { testClient } = await import('@/test/http')

  return {
    serverApiClient: testClient,
    serverAuthApiClient: testClient
  }
})

const firms = [
  { id: '0193a000-0000-7000-8000-0000000000aa', name: 'Acme', role: 'OWNER' }
]

describe('listFirms', () => {
  it("fetches the caller's firms without naming a firm", async () => {
    respondWith(firms)

    expect(await listFirms()).toEqual(firms)
    expect(lastRequest().url).toBe('http://api.test/organizations')
    expect(lastRequest().headers.get('x-org-id')).toBeNull()
    expect(lastRoute()).toBe('/api/v1/organizations/')
  })

  it('rethrows a failure', async () => {
    respondWith({ error: { message: 'Down' } }, 500)

    await expect(listFirms()).rejects.toMatchObject({
      response: { status: 500 }
    })
  })
})

describe('listFirmsWithIdToken', () => {
  it('sends the given ID token instead of the session', async () => {
    respondWith(firms)

    expect(await listFirmsWithIdToken('id-1')).toEqual(firms)
    expect(lastRequest().headers.get('X-Id-Token')).toBe('id-1')
    expect(lastRoute()).toBe('/api/v1/organizations/')
  })
})

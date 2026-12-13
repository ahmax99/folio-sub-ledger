import { setResponseHeader } from '@tanstack/react-start/server'

import { describe, expect, it, vi } from 'vite-plus/test'

import { captureError } from '@/features/error/utils/captureError'
import { catchAsyncError } from '@/features/error/utils/catchError'
import { fetchMock, lastRequest, lastRoute, respondWith } from '@/test/http'

import {
  changeMemberRole,
  listMembers,
  recordFirmSwitch,
  removeMember,
  setupOrganization
} from '../organization.server'

vi.mock('@/lib/serverApiClient.server', async () => {
  const { testClient } = await import('@/test/http')

  return { serverAuthApiClient: testClient }
})

vi.mock('@tanstack/react-start/server', () => ({
  setResponseHeader: vi.fn()
}))

vi.mock('@/features/error/utils/captureError', () => ({
  captureError: vi.fn()
}))

const member = {
  id: '0193a000-0000-7000-8000-000000000001',
  name: 'Jane Doe',
  email: 'jane@acme.test',
  role: 'OWNER'
}
const members = [member]
const ORG_ID = '0193a000-0000-7000-8000-0000000000aa'

describe('setupOrganization', () => {
  it('posts the firm name and returns the organization', async () => {
    respondWith({ id: 'o1', name: 'Acme' })

    expect(await setupOrganization({ name: 'Acme' })).toEqual({
      id: 'o1',
      name: 'Acme'
    })
    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().url).toBe('http://api.test/organizations')
    expect(await lastRequest().json()).toEqual({ name: 'Acme' })
    expect(lastRoute()).toBe('/api/v1/organizations/')
    expect(lastRequest().headers.get('x-org-id')).toBeNull()
  })
})

describe('listMembers', () => {
  it('GETs users and returns the member list', async () => {
    respondWith(members)

    expect(await listMembers(ORG_ID)).toEqual(members)
    expect(lastRequest().method).toBe('GET')
    expect(lastRequest().url).toBe('http://api.test/users')
    expect(lastRoute()).toBe('/api/v1/users/')
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })

  it('marks the response Cache-Control: private, no-store', async () => {
    respondWith(members)

    await listMembers(ORG_ID)

    expect(setResponseHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store'
    )
  })

  it('maps a failed list to an AppError that carries no member name or email', async () => {
    respondWith({ error: { message: 'Down' } }, 500)

    const result = await catchAsyncError(listMembers(ORG_ID))

    expect(result.isErr()).toBe(true)
    const [captured] = vi.mocked(captureError).mock.lastCall ?? []
    const { message, fields } = captured as {
      message: string
      fields?: unknown
    }
    const serialized = JSON.stringify({ message, fields })
    expect(serialized).not.toContain('@')
    expect(serialized).not.toContain('Jane Doe')
  })
})

describe('changeMemberRole', () => {
  it('PATCHes users/:id/role with the role and returns the member', async () => {
    respondWith({ ...member, role: 'ANALYST' })

    expect(
      await changeMemberRole(ORG_ID, member.id, { role: 'ANALYST' })
    ).toEqual({
      ...member,
      role: 'ANALYST'
    })
    expect(lastRequest().method).toBe('PATCH')
    expect(lastRequest().url).toBe(`http://api.test/users/${member.id}/role`)
    expect(await lastRequest().json()).toEqual({ role: 'ANALYST' })
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })
})

describe('recordFirmSwitch', () => {
  it('POSTs the from-firm to organizations/switch with the destination as X-Org-Id', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    await recordFirmSwitch(ORG_ID, { fromOrgId: null })

    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().url).toBe('http://api.test/organizations/switch')
    expect(await lastRequest().json()).toEqual({ fromOrgId: null })
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })
})

describe('removeMember', () => {
  it('sends DELETE users/:id', async () => {
    respondWith(member)

    await removeMember(ORG_ID, member.id)

    expect(lastRequest().method).toBe('DELETE')
    expect(lastRequest().url).toBe(`http://api.test/users/${member.id}`)
    expect(lastRequest().headers.get('x-org-id')).toBe(ORG_ID)
  })
})

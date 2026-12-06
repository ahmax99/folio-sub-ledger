import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'

import { describe, expect, it, vi } from 'vite-plus/test'

import { openInvitation } from '../../invitations.functions'
import { loadInvitationLanding } from '../landing'
import { invitationLandingQueryOptions } from '../queries'

vi.mock('../../invitations.functions', () => ({
  openInvitation: vi.fn(),
  fetchInvitationLanding: vi.fn(),
  fetchInvitations: vi.fn()
}))

const landing = {
  organizationName: 'Acme',
  role: 'ANALYST' as const,
  expiresAt: '2026-12-12T00:00:00.000Z'
}

describe('loadInvitationLanding', () => {
  it('sends the fragment token to the BFF and redirects to the address without it', async () => {
    vi.mocked(openInvitation).mockResolvedValue(landing)
    const queryClient = new QueryClient()

    const thrown = await loadInvitationLanding({
      hash: 'org.secret',
      queryClient
    }).catch((error: unknown) => error)

    expect(openInvitation).toHaveBeenCalledWith({
      data: { token: 'org.secret' }
    })
    expect(isRedirect(thrown)).toBe(true)
    const { options } = thrown as { options: Record<string, unknown> }
    expect(options).toMatchObject({
      to: '/invitations/accept',
      replace: true
    })
    expect(JSON.stringify(options)).not.toContain('secret')
    expect(
      queryClient.getQueryData(invitationLandingQueryOptions.queryKey)
    ).toEqual(landing)
  })

  it('without a fragment reads the invitation from the cookie', async () => {
    vi.mocked(openInvitation).mockClear()
    const queryClient = new QueryClient()
    queryClient.setQueryData(invitationLandingQueryOptions.queryKey, landing)

    await loadInvitationLanding({ hash: '', queryClient })

    expect(openInvitation).not.toHaveBeenCalled()
  })
})

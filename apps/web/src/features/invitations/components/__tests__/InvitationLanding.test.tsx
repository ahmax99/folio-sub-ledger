import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { acceptInvitation } from '../../invitations.functions'
import { InvitationLanding } from '../InvitationLanding'

vi.mock('../../invitations.functions', () => ({
  acceptInvitation: vi.fn()
}))

vi.mock('@/features/auth/lib/queries', () => ({
  sessionQueryOptions: { queryKey: ['auth', 'session'] }
}))

const landing = {
  organizationName: 'Acme Accounting',
  role: 'REVIEWER' as const,
  expiresAt: '2026-12-12T09:00:00.000Z'
}

describe('InvitationLanding', () => {
  it('shows a signed-out visitor the firm, role and a sign-in link back to the invitation', async () => {
    await renderWithProviders(
      <InvitationLanding landing={landing} session={{ status: 'signed-out' }} />
    )

    expect(screen.getByText('Acme Accounting')).toBeDefined()
    expect(screen.getByText('Reviewer')).toBeDefined()
    expect(
      screen
        .getByRole('link', { name: 'Sign in to accept' })
        .getAttribute('href')
    ).toBe('/api/auth/login?callbackUrl=%2Finvitations%2Faccept')
    expect(
      screen
        .getByRole('link', { name: 'Create an account' })
        .getAttribute('href')
    ).toBe('/api/auth/login?callbackUrl=%2Finvitations%2Faccept&screen=signup')
  })

  it('shows the generic message without a firm name for an invalid token', async () => {
    await renderWithProviders(
      <InvitationLanding landing={null} session={{ status: 'signed-out' }} />
    )

    expect(
      screen.getByRole('heading', { name: "This invitation can't be used" })
    ).toBeDefined()
    expect(screen.queryByText('Acme Accounting')).toBeNull()
  })

  it('lets a signed-in invitee join the firm', async () => {
    vi.mocked(acceptInvitation).mockResolvedValue({
      status: 'accepted',
      orgId: '0193a000-0000-7000-8000-000000000009',
      role: 'REVIEWER'
    })
    const { user, router } = await renderWithProviders(
      <InvitationLanding
        landing={landing}
        session={{ status: 'no-organization' }}
      />
    )

    await user.click(
      screen.getByRole('button', { name: /join acme accounting/i })
    )

    expect(acceptInvitation).toHaveBeenCalled()
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/organization')
    )
  })

  it('shows a refusal from the API inline', async () => {
    vi.mocked(acceptInvitation).mockResolvedValue({
      status: 'refused',
      code: 'FORBIDDEN',
      message:
        'This invitation was sent to a different email address. Sign in with that address.'
    })
    const { user } = await renderWithProviders(
      <InvitationLanding
        landing={landing}
        session={{ status: 'no-organization' }}
      />
    )

    await user.click(
      screen.getByRole('button', { name: /join acme accounting/i })
    )

    expect(
      await screen.findByText(
        'This invitation was sent to a different email address. Sign in with that address.'
      )
    ).toBeDefined()
    expect(
      screen.getByRole('link', { name: 'Log out and switch account' })
    ).toBeDefined()
    // Moving focus makes screen readers announce the refusal.
    expect(document.activeElement).toBe(
      screen.getByRole('heading', {
        name: "You can't accept this invitation with this account"
      })
    )
  })
})

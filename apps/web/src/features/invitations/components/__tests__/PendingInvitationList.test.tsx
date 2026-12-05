import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { revokeInvitation } from '../../invitations.functions'
import { PendingInvitationList } from '../PendingInvitationList'

import { invitation } from './fixtures'

vi.mock('../../invitations.functions', () => ({
  fetchInvitations: vi.fn(),
  inviteMember: vi.fn(),
  revokeInvitation: vi.fn()
}))

describe('PendingInvitationList', () => {
  it('shows email, role, sent and expiry for each invitation', async () => {
    await renderWithProviders(
      <PendingInvitationList
        invitations={[invitation(1, { role: 'REVIEWER' })]}
      />
    )

    const row = screen.getAllByRole('row')[1]!
    expect(
      within(row).getAllByText('invitee1@acme.test').length
    ).toBeGreaterThan(0)
    expect(within(row).getByText('Reviewer')).toBeDefined()
    expect(within(row).getByText('5 Dec 2026')).toBeDefined()
    expect(within(row).getAllByText('12 Dec 2026').length).toBeGreaterThan(0)
  })

  it('says so when nothing is pending', async () => {
    await renderWithProviders(<PendingInvitationList invitations={[]} />)

    expect(screen.getByText(/^No pending invitations/)).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('Revoke calls the revoke mutation after confirming', async () => {
    vi.mocked(revokeInvitation).mockResolvedValue(undefined)
    const { user } = await renderWithProviders(
      <PendingInvitationList invitations={[invitation(1)]} />
    )

    await user.click(
      screen.getByRole('button', {
        name: 'Revoke invitation for invitee1@acme.test'
      })
    )
    expect(revokeInvitation).not.toHaveBeenCalled()

    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: /^revoke invitation/i })
    )

    expect(revokeInvitation).toHaveBeenCalledWith({
      data: { id: invitation(1).id }
    })
  })
})

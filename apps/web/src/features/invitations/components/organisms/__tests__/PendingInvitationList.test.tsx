import { Suspense } from 'react'

import type { InvitationListItem } from '@shared/config'
import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

const ORG_ID = '0193a000-0000-7000-8000-0000000000aa'

import {
  fetchInvitations,
  revokeInvitation
} from '../../../invitations.functions'
import { PendingInvitationList } from '../PendingInvitationList'

import { invitation } from './fixtures'

vi.mock('../../../invitations.functions', () => ({
  fetchInvitations: vi.fn(),
  inviteMember: vi.fn(),
  revokeInvitation: vi.fn()
}))

const renderList = (invitations: InvitationListItem[]) => {
  vi.mocked(fetchInvitations).mockResolvedValue(invitations)

  return renderWithProviders(
    // A route match supplies this boundary in the app.
    <Suspense fallback={null}>
      <PendingInvitationList orgId={ORG_ID} />
    </Suspense>
  )
}

describe('PendingInvitationList', () => {
  it('shows email, role, sent and expiry for each invitation', async () => {
    await renderList([invitation(1, { role: 'REVIEWER' })])

    const row = (await screen.findAllByRole('row'))[1]!
    expect(
      within(row).getAllByText('invitee1@acme.test').length
    ).toBeGreaterThan(0)
    expect(within(row).getByText('Reviewer')).toBeDefined()
    expect(within(row).getByText('5 Dec 2026')).toBeDefined()
    expect(within(row).getAllByText('12 Dec 2026').length).toBeGreaterThan(0)
  })

  it('says so when nothing is pending', async () => {
    await renderList([])

    expect(await screen.findByText(/^No pending invitations/)).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('Revoke calls the revoke mutation after confirming', async () => {
    vi.mocked(revokeInvitation).mockResolvedValue(undefined)
    const { user } = await renderList([invitation(1)])

    await user.click(
      await screen.findByRole('button', {
        name: 'Revoke invitation for invitee1@acme.test'
      })
    )
    expect(revokeInvitation).not.toHaveBeenCalled()

    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: /^revoke invitation/i })
    )

    expect(revokeInvitation).toHaveBeenCalledWith({
      data: { orgId: ORG_ID, id: invitation(1).id }
    })
  })
})

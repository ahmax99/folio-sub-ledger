import { Suspense } from 'react'

import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { renderWithProviders } from '@/test/render'

import {
  fetchInvitations,
  revokeInvitation
} from '../../../invitations.functions'
import { MemberInvitations } from '../MemberInvitations'

import { invitation, memberOf } from './fixtures'

vi.mock('../../../invitations.functions', () => ({
  fetchInvitations: vi.fn(),
  inviteMember: vi.fn(),
  revokeInvitation: vi.fn()
}))

const renderAs = (role: 'OWNER' | 'ANALYST' | 'REVIEWER') => {
  vi.mocked(fetchInvitations).mockResolvedValue([invitation(1)])

  return renderWithProviders(
    <AbilityProvider rules={getUserPermissions(memberOf(role)).rules}>
      {/* A route match supplies this boundary in the app. */}
      <Suspense fallback={null}>
        <MemberInvitations orgId="0193a000-0000-7000-8000-0000000000aa" />
      </Suspense>
    </AbilityProvider>
  )
}

describe('MemberInvitations', () => {
  it('renders the invite form and pending list for an Owner', async () => {
    await renderAs('OWNER')

    expect(
      await screen.findByRole('heading', { name: 'Invite a colleague' })
    ).toBeDefined()
    expect(
      await screen.findByRole('heading', { name: 'Pending invitations' })
    ).toBeDefined()
    expect(screen.getByText('invitee1@acme.test')).toBeDefined()
  })

  it.each(['ANALYST', 'REVIEWER'] as const)(
    'renders nothing for a %s',
    async (role) => {
      await renderAs(role)

      expect(screen.queryByRole('heading')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
      expect(fetchInvitations).not.toHaveBeenCalled()
    }
  )

  it('removes a revoked invitation from the list', async () => {
    const { user } = await renderAs('OWNER')
    vi.mocked(revokeInvitation).mockResolvedValue(undefined)
    vi.mocked(fetchInvitations).mockResolvedValue([])

    await user.click(
      await screen.findByRole('button', {
        name: 'Revoke invitation for invitee1@acme.test'
      })
    )
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: /^revoke invitation/i })
    )

    expect(await screen.findByText(/^No pending invitations/)).toBeDefined()
    expect(screen.queryByText('invitee1@acme.test')).toBeNull()
  })
})

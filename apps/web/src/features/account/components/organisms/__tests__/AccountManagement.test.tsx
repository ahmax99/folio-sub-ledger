import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { AccountManagement } from '../AccountManagement'

vi.mock('../../../account.functions', () => ({
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  fetchPresignedUrl: vi.fn()
}))
vi.mock('@/features/auth/auth.functions', () => ({
  fetchSessionState: vi.fn()
}))

describe('AccountManagement', () => {
  it('opens the profile editor', async () => {
    const { user, router } = await renderWithProviders(
      <AccountManagement
        firmName="Acme"
        isLastFirm
        orgId="0193a000-0000-7000-8000-0000000000aa"
        activeTab="profile"
        onTabChange={vi.fn()}
      />,
      { path: '/account' }
    )

    await user.click(screen.getByRole('button', { name: 'Update Profile' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        '/firms/0193a000-0000-7000-8000-0000000000aa/account/edit'
      )
    )
  })

  it('reports the selected tab', async () => {
    const onTabChange = vi.fn()
    const { user } = await renderWithProviders(
      <AccountManagement
        firmName="Acme"
        isLastFirm
        orgId="0193a000-0000-7000-8000-0000000000aa"
        activeTab="profile"
        onTabChange={onTabChange}
      />
    )

    await user.click(screen.getByRole('tab', { name: /danger zone/i }))

    expect(onTabChange).toHaveBeenCalledWith('danger-zone')
  })

  it('shows the delete action on the danger zone tab', async () => {
    await renderWithProviders(
      <AccountManagement
        firmName="Acme"
        isLastFirm
        orgId="0193a000-0000-7000-8000-0000000000aa"
        activeTab="danger-zone"
        onTabChange={vi.fn()}
      />
    )

    expect(screen.getByRole('button', { name: 'Delete account' })).toBeDefined()
  })

  it('stacks the delete action under its text on phones, side by side from sm', async () => {
    await renderWithProviders(
      <AccountManagement
        firmName="Acme"
        isLastFirm
        orgId="0193a000-0000-7000-8000-0000000000aa"
        activeTab="danger-zone"
        onTabChange={vi.fn()}
      />
    )

    const classes = (
      screen
        .getByRole('button', { name: 'Delete account' })
        .closest('[data-slot="card"]')?.className ?? ''
    ).split(' ')
    expect(classes).toContain('sm:flex-row')
    expect(classes).not.toContain('flex-row')
  })
})

import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { leaveAndSignOut } from '@/features/auth/lib/leaveAndSignOut'
import { renderWithProviders } from '@/test/render'

import { deleteUser } from '../../../account.functions'
import { DeleteAccountButton } from '../DeleteAccountButton'

vi.mock('../../../account.functions', () => ({
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  fetchPresignedUrl: vi.fn()
}))
vi.mock('@/features/auth/auth.functions', () => ({ logout: vi.fn() }))
vi.mock('@/features/auth/lib/leaveAndSignOut', () => ({
  leaveAndSignOut: vi.fn((leave: () => Promise<unknown>) => leave())
}))

describe('DeleteAccountButton', () => {
  it('deletes the account and signs out after confirmation', async () => {
    vi.mocked(deleteUser).mockResolvedValue(undefined)
    const { user } = await renderWithProviders(<DeleteAccountButton />)

    await user.click(
      screen.getByRole('button', { name: 'Delete Account Permanently' })
    )
    await user.click(await screen.findByRole('button', { name: /yes/i }))

    await waitFor(() => expect(leaveAndSignOut).toHaveBeenCalledOnce())
    expect(deleteUser).toHaveBeenCalledOnce()
  })

  it('keeps the account when the confirmation is cancelled', async () => {
    const { user } = await renderWithProviders(<DeleteAccountButton />)

    await user.click(
      screen.getByRole('button', { name: 'Delete Account Permanently' })
    )
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(deleteUser).not.toHaveBeenCalled()
  })
})

import { AppError } from '@shared/config'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { logout } from '../../auth.functions'
import { leaveAndSignOut } from '../leaveAndSignOut'

vi.mock('../../auth.functions', () => ({ logout: vi.fn() }))

const assign = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('location', { assign })
})

describe('leaveAndSignOut', () => {
  it('runs leave, then logs out and redirects to the logout URL', async () => {
    const leave = vi.fn().mockResolvedValue(undefined)
    vi.mocked(logout).mockResolvedValue({ logoutUrl: 'https://auth.test/out' })

    await leaveAndSignOut(leave)

    expect(leave).toHaveBeenCalledBefore(vi.mocked(logout))
    expect(assign).toHaveBeenCalledWith('https://auth.test/out')
  })

  it('does not sign out when leaving fails', async () => {
    const error = new AppError('FORBIDDEN', 'Last owner')

    await expect(leaveAndSignOut(() => Promise.reject(error))).rejects.toBe(
      error
    )
    expect(logout).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })
})

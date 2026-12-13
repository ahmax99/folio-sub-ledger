import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { logout } from '../../auth.functions'
import { signOut } from '../signOut'

vi.mock('../../auth.functions', () => ({ logout: vi.fn() }))

const assign = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('location', { assign })
})

describe('signOut', () => {
  it('logs out, then redirects to the logout URL', async () => {
    vi.mocked(logout).mockResolvedValue({ logoutUrl: 'https://auth.test/out' })

    await signOut()

    expect(assign).toHaveBeenCalledWith('https://auth.test/out')
  })
})

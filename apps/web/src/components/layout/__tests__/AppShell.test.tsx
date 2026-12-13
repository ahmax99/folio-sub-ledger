import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

import { AppShell } from '../AppShell'

// The header's firm switcher reaches a server function; these tests never switch.
vi.mock('@/features/organization/organization.functions', () => ({
  recordFirmSwitch: vi.fn()
}))

describe('AppShell', () => {
  it('offers sign in to a visitor', async () => {
    await renderWithProviders(<AppShell user={null} />)

    expect(
      screen.getByRole('button', { name: /sign in/i }).getAttribute('href')
    ).toBe('/auth/login')
  })

  it('leaves sign in out when showSignIn is false', async () => {
    await renderWithProviders(<AppShell showSignIn={false} user={null} />)

    expect(screen.queryByRole('button', { name: /sign in/i })).toBeNull()
  })

  it('shows the member header', async () => {
    await renderWithProviders(<AppShell user={testUser} />)

    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeDefined()
    expect(screen.getByText('Acme')).toBeDefined()
  })
})

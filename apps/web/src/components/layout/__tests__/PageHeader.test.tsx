import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

import { PageHeader } from '../PageHeader'

// The header's firm switcher reaches a server function; these tests never switch.
vi.mock('@/features/organization/organization.functions', () => ({
  recordFirmSwitch: vi.fn()
}))

describe('PageHeader', () => {
  it('offers sign in to visitors', async () => {
    await renderWithProviders(<PageHeader signedIn={false} user={null} />)

    expect(
      screen.getByRole('button', { name: /sign in/i }).getAttribute('href')
    ).toBe('/auth/login')
    expect(screen.queryByRole('button', { name: 'Sign Out' })).toBeNull()
  })

  it('can leave sign in out, for pages with their own sign-in action', async () => {
    await renderWithProviders(
      <PageHeader showSignIn={false} signedIn={false} user={null} />
    )

    expect(screen.queryByRole('button', { name: /sign in/i })).toBeNull()
  })

  it('shows the firm, role and account links to members', async () => {
    await renderWithProviders(<PageHeader signedIn user={testUser} />)

    expect(screen.getByText('Acme')).toBeDefined()
    expect(screen.getByText('Owner')).toBeDefined()
    expect(
      screen.getByRole('button', { name: 'Go to Account' }).getAttribute('href')
    ).toBe(`/firms/${testUser.orgId}/account`)
    expect(
      screen.getByRole('button', { name: 'Sign Out' }).getAttribute('href')
    ).toBe('/api/auth/logout')
  })

  it('opens a firm switcher instead of the plain name when the caller has several firms', async () => {
    const firms = [
      { id: testUser.orgId, name: 'Acme', role: 'OWNER' },
      {
        id: '0193a000-0000-7000-8000-0000000000bb',
        name: 'Bolt',
        role: 'ANALYST'
      }
    ] as const

    await renderWithProviders(
      <PageHeader firms={[...firms]} signedIn user={testUser} />
    )

    expect(
      screen.getByRole('button', { name: 'Switch firm, current: Acme' })
    ).toBeDefined()
  })

  it('links a signed-in visitor outside a firm to their firms, with no firm name', async () => {
    await renderWithProviders(<PageHeader signedIn user={null} />)

    expect(
      screen.getByRole('button', { name: /your firms/i }).getAttribute('href')
    ).toBe('/firms')
    expect(screen.queryByText('Acme')).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeDefined()
  })
})

import type { Role } from '@shared/config'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'

import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

import { FirmHomeLinks } from '../FirmHomeLinks'

const ORG = testUser.orgId

const renderAs = (role: Role) =>
  renderWithProviders(
    <AbilityProvider rules={getUserPermissions({ ...testUser, role }).rules}>
      <FirmHomeLinks orgId={ORG} />
    </AbilityProvider>
  )

describe('FirmHomeLinks', () => {
  it.each<Role>(['OWNER', 'ANALYST'])(
    'an %s sees View portfolios before View members, linking to the portfolios page',
    async (role) => {
      await renderAs(role)

      const links = screen.getAllByRole('button')
      expect(links.map((link) => link.textContent)).toEqual([
        'View portfolios',
        'View members'
      ])
      expect(links[0]?.getAttribute('href')).toBe(`/firms/${ORG}/portfolios`)
    }
  )

  it('a Reviewer sees View members and no View portfolios', async () => {
    await renderAs('REVIEWER')

    expect(
      screen.getAllByRole('button').map((link) => link.textContent)
    ).toEqual(['View members'])
  })
})

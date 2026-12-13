import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'

import { renderWithProviders } from '@/test/render'

import { FirmChooser } from '../FirmChooser'

const firms = [
  { id: '0193a000-0000-7000-8000-0000000000aa', name: 'Acme', role: 'OWNER' },
  { id: '0193a000-0000-7000-8000-0000000000bb', name: 'Bolt', role: 'ANALYST' }
] as const

describe('FirmChooser', () => {
  it('lists each firm with its role', async () => {
    await renderWithProviders(<FirmChooser firms={[...firms]} />)

    const list = screen.getByRole('list', { name: 'Your firms' })
    const rows = within(list).getAllByRole('button')
    expect(rows.map((row) => row.textContent)).toEqual([
      'AAcmeOwner',
      'BBoltAnalyst'
    ])
  })

  it('choosing a firm navigates to /firms/$orgId', async () => {
    const { user, router } = await renderWithProviders(
      <FirmChooser firms={[...firms]} />
    )

    await user.click(screen.getByRole('button', { name: /Bolt/ }))

    expect(router.state.location.pathname).toBe(`/firms/${firms[1].id}`)
  })
})

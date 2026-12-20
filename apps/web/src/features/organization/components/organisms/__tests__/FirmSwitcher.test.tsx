import type { FirmSummary } from '@shared/config'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

import { recordFirmSwitch } from '../../../organization.functions'
import { FirmSwitcher } from '../FirmSwitcher'

vi.mock('../../../organization.functions', () => ({
  recordFirmSwitch: vi.fn()
}))

const current: FirmSummary = {
  id: testUser.orgId,
  name: 'Acme',
  role: 'OWNER'
}
const other: FirmSummary = {
  id: '0193a000-0000-7000-8000-0000000000bb',
  name: 'Bolt',
  role: 'ANALYST'
}

const open = async (firms = [current, other]) => {
  const rendered = await renderWithProviders(
    <FirmSwitcher firms={firms} user={testUser} />
  )
  await rendered.user.click(
    screen.getByRole('button', { name: 'Switch firm, current: Acme' })
  )

  return rendered
}

describe('FirmSwitcher', () => {
  beforeEach(() => {
    vi.mocked(recordFirmSwitch).mockReset().mockResolvedValue(undefined)
  })

  it("lists the caller's other firms", async () => {
    await open()

    expect(
      (await screen.findAllByRole('menuitemradio')).map(
        (item) => item.textContent
      )
    ).toEqual(['AcmeOwner', 'BoltAnalyst'])
    expect(
      screen
        .getByRole('menuitemradio', { name: /Acme/ })
        .getAttribute('aria-checked')
    ).toBe('true')
  })

  // jsdom has no layout, so the classes that wrap the name stand in for it.
  it('shows a long firm name in full in the open menu', async () => {
    const name = 'Harrington Whitlock Abernathy '.repeat(4).slice(0, 100)
    await open([current, { ...other, name }])

    const label = await screen.findByText(name.trim())

    expect(label.className).toContain('wrap-anywhere')
    expect(label.className).not.toContain('truncate')
  })

  it('selecting a firm calls recordFirmSwitch with fromOrgId = current and orgId = target, then navigates to /firms/<target>', async () => {
    const { user, router } = await open()

    await user.click(await screen.findByRole('menuitemradio', { name: /Bolt/ }))

    expect(recordFirmSwitch).toHaveBeenCalledWith({
      data: { orgId: other.id, fromOrgId: current.id }
    })
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/firms/${other.id}`)
    )
  })

  it("marks the target firm's cached queries stale before it opens, and leaves the current firm's alone", async () => {
    const { user, queryClient } = await open()
    const targetKey = ['organization', other.id, 'members']
    const currentKey = ['organization', current.id, 'members']
    queryClient.setQueryData(targetKey, { items: [] })
    queryClient.setQueryData(currentKey, { items: [] })

    await user.click(await screen.findByRole('menuitemradio', { name: /Bolt/ }))

    await waitFor(() =>
      expect(queryClient.getQueryState(targetKey)?.isInvalidated).toBe(true)
    )
    expect(queryClient.getQueryState(currentKey)?.isInvalidated).toBe(false)
  })

  it('choosing the current firm sends nothing', async () => {
    const { user } = await open()

    await user.click(await screen.findByRole('menuitemradio', { name: /Acme/ }))

    expect(recordFirmSwitch).not.toHaveBeenCalled()
  })

  it('is not rendered with one firm', async () => {
    await renderWithProviders(
      <FirmSwitcher firms={[current]} user={testUser} />
    )

    expect(screen.queryByRole('button', { name: /switch firm/i })).toBeNull()
  })
})

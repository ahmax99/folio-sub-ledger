import { Suspense, useState } from 'react'

import type { PortfolioList as Portfolios, Role } from '@shared/config'
import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

import { portfoliosQueryOptions } from '../../../lib/queries'
import { createPortfolio, fetchPortfolios } from '../../../portfolios.functions'
import { PortfolioList } from '../PortfolioList'

vi.mock('../../../portfolios.functions', () => ({
  createPortfolio: vi.fn(),
  fetchPortfolios: vi.fn()
}))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))
vi.mock('@/features/error/lib/showError', () => ({ showError: vi.fn() }))

const A = testUser.orgId
const B = '0193a000-0000-7000-8000-0000000000bb'
const portfolio = (n: number, name: string) => ({
  id: `0193a000-0000-7000-8000-00000000010${n}`,
  name,
  createdAt: `2026-12-0${n}T10:00:00.000Z`,
  updatedAt: `2026-12-0${n}T10:00:00.000Z`
})
const acme = portfolio(1, 'Acme Trust')
const rowan = portfolio(2, 'Rowan Street Dental LLC')

const withAbility = (role: Role, ui: React.ReactNode) => (
  <AbilityProvider rules={getUserPermissions({ ...testUser, role }).rules}>
    <Suspense fallback={<p>Loading portfolios</p>}>{ui}</Suspense>
  </AbilityProvider>
)

const renderList = async (lists: Portfolios[], role: Role = 'ANALYST') => {
  for (const list of lists)
    vi.mocked(fetchPortfolios).mockResolvedValueOnce(list)
  const rendered = await renderWithProviders(
    withAbility(role, <PortfolioList orgId={A} />)
  )
  await screen.findByRole('heading', { level: 1, name: 'Portfolios' })

  return rendered
}

const countLine = () =>
  document.querySelector('[data-slot="section-heading"] p')?.textContent ??
  undefined

const newPortfolioButtons = () =>
  screen.queryAllByRole('button', { name: 'New portfolio' })

beforeEach(() => {
  vi.mocked(fetchPortfolios).mockReset()
  vi.mocked(createPortfolio).mockReset()
})

describe('PortfolioList', () => {
  it("lists each portfolio's name and created date with a count", async () => {
    await renderList([[acme, rowan]])

    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows.slice(1).map((row) => row.textContent)).toEqual([
      'Acme Trust1 Dec 2026',
      'Rowan Street Dental LLC2 Dec 2026'
    ])
    expect(countLine()).toBe('2 portfolios')
  })

  it('each row links to its own portfolio under this firm', async () => {
    await renderList([[acme, rowan]])

    for (const { id, name } of [acme, rowan])
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(
        `/firms/${A}/portfolios/${id}`
      )
  })

  it("reads '1 portfolio' for one", async () => {
    await renderList([[acme]])

    expect(countLine()).toBe('1 portfolio')
  })

  it('with portfolios, New portfolio appears once, in the title row', async () => {
    await renderList([[acme]])

    expect(newPortfolioButtons()).toHaveLength(1)
    expect(screen.queryByText('No portfolios yet')).toBeNull()
  })

  it('with none, shows the empty state with New portfolio inside it and no count line', async () => {
    await renderList([[]])

    const empty = screen
      .getByRole('heading', { level: 2, name: 'No portfolios yet' })
      .closest('[data-slot="empty"]') as HTMLElement
    expect(newPortfolioButtons()).toHaveLength(1)
    expect(
      within(empty).getByRole('button', { name: 'New portfolio' })
    ).toBeDefined()
    expect(countLine()).toBeUndefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('an Analyst sees New portfolio; a member without Portfolio create (Reviewer rules) sees none', async () => {
    const { unmount } = await renderList([[acme]], 'ANALYST')
    expect(newPortfolioButtons()).toHaveLength(1)
    unmount()

    await renderList([[]], 'REVIEWER')
    expect(newPortfolioButtons()).toHaveLength(0)
  })

  it('New portfolio opens the dialog; after a successful create the new name appears without a reload', async () => {
    const { user } = await renderList([[], [rowan]])
    vi.mocked(createPortfolio).mockResolvedValue({
      status: 'created',
      portfolio: rowan
    })

    await user.click(screen.getByRole('button', { name: 'New portfolio' }))
    await user.type(await screen.findByLabelText('Portfolio name'), rowan.name)
    await user.click(screen.getByRole('button', { name: /^Create portfolio/ }))

    expect(
      await screen.findByRole('cell', { name: 'Rowan Street Dental LLC' })
    ).toBeDefined()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(fetchPortfolios).toHaveBeenCalledTimes(2)
  })

  it("switching from firm A to firm B never shows A's names, including while B loads", async () => {
    let resolveB: (list: Portfolios) => void = () => {}
    vi.mocked(fetchPortfolios).mockImplementation(({ data }) =>
      data.orgId === B
        ? new Promise<Portfolios>((resolve) => {
            resolveB = resolve
          })
        : Promise.resolve([acme])
    )
    const Harness = () => {
      const [orgId, setOrgId] = useState(A)

      return (
        <>
          <button onClick={() => setOrgId(B)} type="button">
            Switch firm
          </button>
          {/* Keyed like a route match: firm A's tree unmounts instead of hiding behind the fallback. */}
          <Suspense fallback={<p>Loading portfolios</p>} key={orgId}>
            <PortfolioList orgId={orgId} />
          </Suspense>
        </>
      )
    }
    const { user, queryClient } = await renderWithProviders(
      withAbility('ANALYST', <Harness />)
    )
    queryClient.setQueryData(portfoliosQueryOptions(A).queryKey, [acme])
    await screen.findByRole('cell', { name: 'Acme Trust' })

    const leaks: string[] = []
    const observer = new MutationObserver(() => {
      if (document.body.textContent?.includes('Acme Trust'))
        leaks.push(document.body.textContent)
    })
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    })

    await user.click(screen.getByRole('button', { name: 'Switch firm' }))
    expect(await screen.findByText('Loading portfolios')).toBeDefined()
    await act(async () => resolveB([rowan]))
    await screen.findByRole('cell', { name: 'Rowan Street Dental LLC' })
    observer.disconnect()

    expect(leaks).toEqual([])
    expect(screen.queryByText('Acme Trust')).toBeNull()
  })

  it('no portfolio name appears in document.title', async () => {
    await renderList([[acme, rowan]])

    expect(document.title).not.toContain('Acme')
    expect(document.title).not.toContain('Rowan')
  })
})

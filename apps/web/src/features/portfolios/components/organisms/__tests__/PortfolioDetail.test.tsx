import { Suspense } from 'react'

import type { Portfolio, Role } from '@shared/config'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { getUserPermissions } from '@/features/auth/lib/permission'
import { AbilityProvider } from '@/features/auth/providers/PermissionProvider'
import { testUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

import { fetchPortfolio, renamePortfolio } from '../../../portfolios.functions'
import { PortfolioDetail } from '../PortfolioDetail'

vi.mock('../../../portfolios.functions', () => ({
  createPortfolio: vi.fn(),
  fetchPortfolio: vi.fn(),
  fetchPortfolios: vi.fn(),
  renamePortfolio: vi.fn()
}))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))

const FIRM = 'Northwind Accounting'
const NEW_NAME = 'Acme Family Trust'
const acme = {
  id: '0193a000-0000-7000-8000-000000000101',
  name: 'Acme Trust',
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
}
const fallback = vi.fn()
const Fallback = () => {
  fallback()

  return <p>Loading portfolio</p>
}

const renderDetail = async (
  portfolio: Portfolio = acme,
  role: Role = 'ANALYST'
) => {
  vi.mocked(fetchPortfolio).mockResolvedValue(portfolio)
  const rendered = await renderWithProviders(
    <AbilityProvider rules={getUserPermissions({ ...testUser, role }).rules}>
      <Suspense fallback={<Fallback />}>
        <PortfolioDetail
          firmName={FIRM}
          orgId={testUser.orgId}
          portfolioId={portfolio.id}
        />
      </Suspense>
    </AbilityProvider>
  )
  await screen.findByRole('heading', { level: 1, name: portfolio.name })
  fallback.mockClear()

  return rendered
}

const renameButton = () =>
  screen.queryByRole('button', { name: 'Rename portfolio' })

const renameTo = async (
  { user }: Awaited<ReturnType<typeof renderDetail>>,
  name: string
) => {
  await user.click(renameButton() as HTMLElement)
  const input = await screen.findByLabelText('Portfolio name')
  await user.clear(input)
  await user.type(input, name)
  await user.click(screen.getByRole('button', { name: /Save name/ }))
}

beforeEach(() => {
  vi.mocked(fetchPortfolio).mockReset()
  vi.mocked(renamePortfolio).mockReset()
})

describe('PortfolioDetail', () => {
  it('the h1 is the portfolio name and the full firm name is under it', async () => {
    await renderDetail()

    const heading = screen.getByRole('heading', { level: 1 })
    const firm = screen.getByText(`Client of ${FIRM}`)
    expect(heading.nextElementSibling).toBe(firm)
    for (const element of [heading, firm])
      expect(element.closest('.truncate')).toBeNull()
  })

  it('a long name with no spaces can wrap in the heading and the body', async () => {
    const name = 'W'.repeat(120)
    await renderDetail({ ...acme, name })

    for (const element of [
      screen.getByRole('heading', { level: 1 }),
      screen.getByText(new RegExp(`${name} has none`))
    ])
      expect(element.closest('.wrap-anywhere')).not.toBeNull()
  })

  it.each<[Role, boolean]>([
    ['OWNER', true],
    ['ANALYST', true],
    ['REVIEWER', false]
  ])('an %s sees Rename portfolio: %s', async (role, shown) => {
    await renderDetail(acme, role)

    expect(renameButton() !== null).toBe(shown)
  })

  it('after a rename, the heading and body show the new name with no loading flash, and the form reopens with it', async () => {
    const rendered = await renderDetail()
    vi.mocked(renamePortfolio).mockResolvedValue({
      status: 'renamed',
      portfolio: { ...acme, name: NEW_NAME }
    })

    await renameTo(rendered, NEW_NAME)

    expect(
      await screen.findByRole('heading', { level: 1, name: NEW_NAME })
    ).toBeDefined()
    expect(screen.getByText(new RegExp(`${NEW_NAME} has none`))).toBeDefined()
    expect(fallback).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await rendered.user.click(renameButton() as HTMLElement)
    expect(
      (await screen.findByLabelText<HTMLInputElement>('Portfolio name')).value
    ).toBe(NEW_NAME)
  })

  it.each([
    [
      'a taken name',
      () =>
        vi.mocked(renamePortfolio).mockResolvedValue({ status: 'name_taken' })
    ],
    [
      'a failure',
      () => vi.mocked(renamePortfolio).mockRejectedValue(new Error('Down'))
    ]
  ])('after %s, the heading keeps the saved name', async (_, refuse) => {
    refuse()
    const rendered = await renderDetail()

    await renameTo(rendered, NEW_NAME)

    await waitFor(() => expect(renamePortfolio).toHaveBeenCalledTimes(1))
    expect(
      screen.getByRole('heading', { level: 1, hidden: true }).textContent
    ).toBe(acme.name)
  })
})

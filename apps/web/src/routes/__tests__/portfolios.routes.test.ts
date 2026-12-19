import { isNotFound } from '@tanstack/react-router'

import type { Role } from '@shared/config'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { portfoliosQueryOptions } from '@/features/portfolios/lib/queries'
import {
  fetchPortfolio,
  fetchPortfolios
} from '@/features/portfolios/portfolios.functions'
import { testUser } from '@/test/fixtures'
import { loadAt, testFirm } from '@/test/router'

vi.mock('@/features/portfolios/portfolios.functions', () => ({
  fetchPortfolio: vi.fn(),
  fetchPortfolios: vi.fn(),
  createPortfolio: vi.fn(),
  renamePortfolio: vi.fn()
}))

const A = testUser.orgId
const B = '0193a000-0000-7000-8000-0000000000bb'
const FOREIGN = '0193a000-0000-7000-8000-0000000000ee'
const portfolio = (name: string) => ({
  id: '0193a000-0000-7000-8000-000000000101',
  name,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
})

const loadAs = (role: Role, path = `/firms/${A}/portfolios`) =>
  loadAt(path, {
    firms: [{ ...testFirm, role }],
    members: [{ ...testUser, role }]
  })

const notFound = (router: Awaited<ReturnType<typeof loadAt>>['router']) =>
  router.state.matches.some(({ error }) => isNotFound(error))

beforeEach(() => {
  vi.mocked(fetchPortfolios).mockReset()
  vi.mocked(fetchPortfolios).mockResolvedValue([])
  vi.mocked(fetchPortfolio).mockReset()
})

describe('/firms/$orgId/portfolios', () => {
  it.each<Role>(['OWNER', 'ANALYST'])(
    'an %s loads, and fetchPortfolios gets the orgId from the URL',
    async (role) => {
      const { router } = await loadAs(role)

      expect(notFound(router)).toBe(false)
      expect(router.state.matches.at(-1)?.status).toBe('success')
      expect(fetchPortfolios).toHaveBeenCalledWith({ data: { orgId: A } })
    }
  )

  it('a Reviewer gets not-found and fetchPortfolios is never called', async () => {
    const { router } = await loadAs('REVIEWER')

    expect(notFound(router)).toBe(true)
    expect(fetchPortfolios).not.toHaveBeenCalled()
  })

  it('navigating from firm A to firm B fetches B, and the cache holds separate entries', async () => {
    vi.mocked(fetchPortfolios).mockImplementation(async ({ data }) =>
      data.orgId === A ? [portfolio('Acme Trust')] : [portfolio('Bolt LLC')]
    )
    const { router, queryClient } = await loadAt(`/firms/${A}/portfolios`, {
      firms: [testFirm, { id: B, name: 'Bolt', role: 'ANALYST' }],
      members: [testUser, { ...testUser, orgId: B, role: 'ANALYST' }]
    })

    router.history.push(`/firms/${B}/portfolios`)
    await router.load()

    expect(router.state.location.pathname).toBe(`/firms/${B}/portfolios`)
    expect(fetchPortfolios).toHaveBeenLastCalledWith({ data: { orgId: B } })
    expect(
      queryClient.getQueryData(portfoliosQueryOptions(A).queryKey)
    ).toEqual([portfolio('Acme Trust')])
    expect(
      queryClient.getQueryData(portfoliosQueryOptions(B).queryKey)
    ).toEqual([portfolio('Bolt LLC')])
  })

  it('a firm the caller is not in renders not-found', async () => {
    const { router } = await loadAt(`/firms/${FOREIGN}/portfolios`)

    expect(notFound(router)).toBe(true)
    expect(fetchPortfolios).not.toHaveBeenCalled()
  })
})

describe('/firms/$orgId/portfolios/$portfolioId', () => {
  const acme = portfolio('Acme Trust')
  const path = `/firms/${A}/portfolios/${acme.id}`

  it.each<Role>(['OWNER', 'ANALYST'])(
    'an %s loads it with both ids from the URL',
    async (role) => {
      vi.mocked(fetchPortfolio).mockResolvedValue(acme)

      const { router } = await loadAs(role, path)

      expect(notFound(router)).toBe(false)
      expect(router.state.matches.at(-1)?.status).toBe('success')
      expect(fetchPortfolio).toHaveBeenCalledWith({
        data: { orgId: A, portfolioId: acme.id }
      })
    }
  )

  it('a Reviewer opening the URL gets not-found with no portfolio call', async () => {
    const { router } = await loadAs('REVIEWER', path)

    expect(notFound(router)).toBe(true)
    expect(fetchPortfolio).not.toHaveBeenCalled()
    expect(fetchPortfolios).not.toHaveBeenCalled()
  })

  it('an id this firm does not have is not-found', async () => {
    vi.mocked(fetchPortfolio).mockResolvedValue(null)

    const { router } = await loadAs('OWNER', path)

    expect(notFound(router)).toBe(true)
  })

  it('a malformed id is not-found and is never sent', async () => {
    const { router } = await loadAs('OWNER', `/firms/${A}/portfolios/not-an-id`)

    expect(notFound(router)).toBe(true)
    expect(fetchPortfolio).not.toHaveBeenCalled()
  })
})

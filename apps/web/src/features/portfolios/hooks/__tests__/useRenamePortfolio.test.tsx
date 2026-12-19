import { QueryClientProvider } from '@tanstack/react-query'

import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { createQueryClient } from '@/lib/queryClient'

import {
  portfolioQueryOptions,
  portfoliosQueryOptions
} from '../../lib/queries'
import { fetchPortfolios, renamePortfolio } from '../../portfolios.functions'
import { useRenamePortfolio } from '../useRenamePortfolio'

vi.mock('../../portfolios.functions', () => ({
  fetchPortfolio: vi.fn(),
  fetchPortfolios: vi.fn(),
  renamePortfolio: vi.fn()
}))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))
vi.mock('@/features/error/lib/showError', () => ({ showError: vi.fn() }))

const ORG = '0193a000-0000-7000-8000-0000000000aa'
const portfolio = (n: number, name: string) => ({
  id: `0193a000-0000-7000-8000-00000000010${n}`,
  name,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
})
const a = portfolio(1, 'Acme Trust')
const b = portfolio(2, 'Bolt LLC')
const renamedA = { ...a, name: 'Acme Family Trust' }
const rename = { orgId: ORG, portfolioId: a.id, name: renamedA.name }

const keyOf = (id: string) => portfolioQueryOptions(ORG, id).queryKey
const listKey = portfoliosQueryOptions(ORG).queryKey

const setup = async () => {
  const queryClient = createQueryClient()
  queryClient.setQueryData(keyOf(a.id), a)
  queryClient.setQueryData(keyOf(b.id), b)
  // A list that was opened and left: cached, with nothing mounted on it.
  vi.mocked(fetchPortfolios).mockResolvedValueOnce([a, b])
  await queryClient.fetchQuery(portfoliosQueryOptions(ORG))
  const { result } = renderHook(() => useRenamePortfolio(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  })
  const run = () =>
    act(async () => {
      await result.current.mutateAsync(rename).catch(() => {})
    })

  return { queryClient, run }
}

beforeEach(() => {
  vi.mocked(renamePortfolio).mockReset()
  vi.mocked(fetchPortfolios).mockReset()
})

describe('useRenamePortfolio', () => {
  it('sends the ids and the name it was called with', async () => {
    vi.mocked(renamePortfolio).mockResolvedValue({
      status: 'renamed',
      portfolio: renamedA
    })
    const { run } = await setup()

    await run()

    expect(renamePortfolio).toHaveBeenCalledWith({ data: rename })
  })

  it('on renamed, writes the returned portfolio, refetches the unmounted list and leaves other portfolios alone', async () => {
    vi.mocked(renamePortfolio).mockResolvedValue({
      status: 'renamed',
      portfolio: renamedA
    })
    const { queryClient, run } = await setup()
    vi.mocked(fetchPortfolios).mockResolvedValueOnce([renamedA, b])

    await run()

    expect(queryClient.getQueryData(keyOf(a.id))).toEqual(renamedA)
    expect(queryClient.getQueryData(keyOf(b.id))).toEqual(b)
    expect(queryClient.getQueryData(listKey)).toEqual([renamedA, b])
  })

  it('on not_found, writes null and refetches the list', async () => {
    vi.mocked(renamePortfolio).mockResolvedValue({ status: 'not_found' })
    const { queryClient, run } = await setup()
    vi.mocked(fetchPortfolios).mockResolvedValueOnce([b])

    await run()

    expect(queryClient.getQueryData(keyOf(a.id))).toBeNull()
    expect(queryClient.getQueryData(listKey)).toEqual([b])
  })

  it.each([
    [
      'name_taken',
      () =>
        vi.mocked(renamePortfolio).mockResolvedValue({ status: 'name_taken' })
    ],
    [
      'a failure',
      () => vi.mocked(renamePortfolio).mockRejectedValue(new Error('Down'))
    ]
  ])('on %s, changes no cached data', async (_, refuse) => {
    refuse()
    const { queryClient, run } = await setup()

    await run()

    expect(queryClient.getQueryData(keyOf(a.id))).toEqual(a)
    expect(queryClient.getQueryData(listKey)).toEqual([a, b])
    expect(fetchPortfolios).toHaveBeenCalledTimes(1)
  })
})

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { AppError } from '@shared/config'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { showError } from '@/features/error/lib/showError'

import { portfoliosQueryOptions } from '../../lib/queries'
import { createPortfolio } from '../../portfolios.functions'
import { useCreatePortfolio } from '../useCreatePortfolio'

vi.mock('../../portfolios.functions', () => ({
  createPortfolio: vi.fn(),
  fetchPortfolios: vi.fn()
}))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))
vi.mock('@/features/error/lib/showError', () => ({ showError: vi.fn() }))

const ORG = '0193a000-0000-7000-8000-0000000000aa'
const portfolio = {
  id: '0193a000-0000-7000-8000-000000000101',
  name: 'Acme Trust',
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z'
}

const setup = () => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } }
  })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const { result } = renderHook(() => useCreatePortfolio(ORG), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  })
  const run = () =>
    act(async () => {
      await result.current.mutateAsync({ name: 'Acme Trust' }).catch(() => {})
    })

  return { queryClient, invalidate, result, run }
}

beforeEach(() => {
  vi.mocked(showError).mockClear()
  vi.mocked(createPortfolio).mockReset()
})

describe('useCreatePortfolio', () => {
  it('sets meta.inlineError, calls createPortfolio with { data: { name, orgId } } and invalidates the list on success', async () => {
    vi.mocked(createPortfolio).mockResolvedValue(portfolio)
    const { run, invalidate, queryClient } = setup()

    await run()

    expect(createPortfolio).toHaveBeenCalledWith({
      data: { name: 'Acme Trust', orgId: ORG }
    })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: portfoliosQueryOptions(ORG).queryKey
    })
    expect(queryClient.getMutationCache().getAll()[0]?.options.meta).toEqual({
      inlineError: true
    })
  })

  it('a 409 calls no showError', async () => {
    vi.mocked(createPortfolio).mockRejectedValue(
      new AppError(
        'CONFLICT',
        'Your firm already has a portfolio with this name.'
      )
    )
    const { run } = setup()

    await run()

    expect(showError).not.toHaveBeenCalled()
  })

  it('a 500 calls showError once', async () => {
    vi.mocked(createPortfolio).mockRejectedValue(new AppError('INTERNAL_ERROR'))
    const { run } = setup()

    await run()

    expect(showError).toHaveBeenCalledTimes(1)
  })
})

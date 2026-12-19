import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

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

  return { invalidate, run }
}

beforeEach(() => {
  vi.mocked(createPortfolio).mockReset()
})

describe('useCreatePortfolio', () => {
  it('calls createPortfolio with { data: { name, orgId } } and invalidates the list on success', async () => {
    vi.mocked(createPortfolio).mockResolvedValue({
      status: 'created',
      portfolio
    })
    const { run, invalidate } = setup()

    await run()

    expect(createPortfolio).toHaveBeenCalledWith({
      data: { name: 'Acme Trust', orgId: ORG }
    })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: portfoliosQueryOptions(ORG).queryKey
    })
  })
})

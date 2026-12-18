import { describe, expect, it, vi } from 'vite-plus/test'

import { firmQueryKey } from '@/features/organization/lib/queries'

import { portfoliosQueryOptions } from '../queries'

vi.mock('../../portfolios.functions', () => ({ fetchPortfolios: vi.fn() }))
vi.mock('@/features/organization/organization.functions', () => ({
  fetchMembers: vi.fn(),
  fetchCurrentMember: vi.fn()
}))

const A = '0193a000-0000-7000-8000-0000000000aa'
const B = '0193a000-0000-7000-8000-0000000000bb'

describe('portfoliosQueryOptions', () => {
  it('the portfolios key includes the orgId and differs per firm', () => {
    const a = portfoliosQueryOptions(A).queryKey
    const b = portfoliosQueryOptions(B).queryKey

    expect(a).toContain(A)
    expect(a).not.toEqual(b)
  })

  it('the key starts with firmQueryKey(orgId)', () => {
    expect(portfoliosQueryOptions(A).queryKey.slice(0, 2)).toEqual([
      ...firmQueryKey(A)
    ])
  })
})

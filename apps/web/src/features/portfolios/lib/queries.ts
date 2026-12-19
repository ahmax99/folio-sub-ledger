import { queryOptions } from '@tanstack/react-query'

import type { OrgIdParams } from '@shared/config'

import { firmQueryKey } from '@/features/organization/lib/queries'

import { fetchPortfolios } from '../portfolios.functions'

// Under the firm's key, so a firm switch invalidates it and two firms never share a list.
export const portfoliosQueryOptions = (orgId: OrgIdParams['orgId']) =>
  queryOptions({
    queryKey: [...firmQueryKey(orgId), 'portfolios'],
    queryFn: () => fetchPortfolios({ data: { orgId } })
  })

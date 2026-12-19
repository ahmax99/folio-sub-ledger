import { queryOptions } from '@tanstack/react-query'

import type { OrgIdParams } from '@shared/config'

import { firmQueryKey } from '@/features/organization/lib/queries'

import { fetchPortfolio, fetchPortfolios } from '../portfolios.functions'
import type { PortfolioRef } from '../schemas/portfolio.schema'

// Under the firm's key, so a firm switch invalidates it and two firms never share a list.
export const portfoliosQueryOptions = (orgId: OrgIdParams['orgId']) =>
  queryOptions({
    queryKey: [...firmQueryKey(orgId), 'portfolios'],
    queryFn: () => fetchPortfolios({ data: { orgId } })
  })

// Null when the portfolio doesn't exist in this firm.
export const portfolioQueryOptions = (
  orgId: PortfolioRef['orgId'],
  portfolioId: PortfolioRef['portfolioId']
) =>
  queryOptions({
    queryKey: [...firmQueryKey(orgId), 'portfolio', portfolioId],
    queryFn: () => fetchPortfolio({ data: { orgId, portfolioId } })
  })

import { setResponseHeader } from '@tanstack/react-start/server'

import { ORG_ID_HEADER } from '@shared/config'
import type {
  OrgIdParams,
  Portfolio,
  PortfolioBody,
  PortfolioList
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

export const listPortfolios = async (orgId: OrgIdParams['orgId']) => {
  // Portfolio names can be a client's personal name: keep the response out of shared caches.
  setResponseHeader('Cache-Control', 'private, no-store')

  return serverAuthApiClient
    .get('portfolios', {
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/portfolios/' }
    })
    .json<PortfolioList>()
}

export const createPortfolio = async (
  orgId: OrgIdParams['orgId'],
  body: PortfolioBody
) =>
  serverAuthApiClient
    .post('portfolios', {
      json: body,
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/portfolios/' }
    })
    .json<Portfolio>()

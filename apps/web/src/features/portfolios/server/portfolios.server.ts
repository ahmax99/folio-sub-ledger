import { setResponseHeader } from '@tanstack/react-start/server'

import { ERROR_DEFINITIONS, ORG_ID_HEADER } from '@shared/config'
import type {
  OrgIdParams,
  Portfolio,
  PortfolioBody,
  PortfolioList
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

import type { CreatePortfolioOutcome } from '../schemas/portfolio.schema'

const NAME_TAKEN_STATUS = ERROR_DEFINITIONS.CONFLICT.status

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
): Promise<CreatePortfolioOutcome> => {
  const response = await serverAuthApiClient.post('portfolios', {
    json: body,
    headers: { [ORG_ID_HEADER]: orgId },
    context: { route: '/api/v1/portfolios/' },
    throwHttpErrors: (status) => status !== NAME_TAKEN_STATUS
  })
  if (response.status === NAME_TAKEN_STATUS) return { status: 'name_taken' }

  return { status: 'created', portfolio: await response.json<Portfolio>() }
}

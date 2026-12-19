import { setResponseHeader } from '@tanstack/react-start/server'

import { ERROR_DEFINITIONS, findErrorCode, ORG_ID_HEADER } from '@shared/config'
import type {
  OrgIdParams,
  Portfolio,
  PortfolioBody,
  PortfolioList
} from '@shared/config'

import { serverAuthApiClient } from '@/lib/serverApiClient.server'

import type {
  CreatePortfolioOutcome,
  PortfolioRef,
  RenamePortfolioOutcome
} from '../schemas/portfolio.schema'

const NAME_TAKEN_STATUS = ERROR_DEFINITIONS.CONFLICT.status
const NOT_FOUND_STATUS = ERROR_DEFINITIONS.NOT_FOUND.status

const RENAME_REFUSALS = {
  CONFLICT: 'name_taken',
  NOT_FOUND: 'not_found'
} as const

const RENAME_REFUSAL_CODES = Object.keys(RENAME_REFUSALS) as Array<
  keyof typeof RENAME_REFUSALS
>

// Portfolio names can be a client's personal name: keep the response out of shared caches.
const noStore = () => setResponseHeader('Cache-Control', 'private, no-store')

export const listPortfolios = async (orgId: OrgIdParams['orgId']) => {
  noStore()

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

// Null when it doesn't exist: a thrown 404 would lose its code on the way to the browser.
export const getPortfolio = async ({ orgId, portfolioId }: PortfolioRef) => {
  noStore()

  const response = await serverAuthApiClient.get(`portfolios/${portfolioId}`, {
    headers: { [ORG_ID_HEADER]: orgId },
    context: { route: '/api/v1/portfolios/:id' },
    throwHttpErrors: (status) => status !== NOT_FOUND_STATUS
  })

  return response.status === NOT_FOUND_STATUS
    ? null
    : response.json<Portfolio>()
}

export const renamePortfolio = async (
  { orgId, portfolioId }: PortfolioRef,
  body: PortfolioBody
): Promise<RenamePortfolioOutcome> => {
  noStore()

  const response = await serverAuthApiClient.patch(
    `portfolios/${portfolioId}`,
    {
      json: body,
      headers: { [ORG_ID_HEADER]: orgId },
      context: { route: '/api/v1/portfolios/:id' },
      throwHttpErrors: (status) => !findErrorCode(RENAME_REFUSAL_CODES, status)
    }
  )
  const refusal = findErrorCode(RENAME_REFUSAL_CODES, response.status)
  if (refusal) return { status: RENAME_REFUSALS[refusal] }

  return { status: 'renamed', portfolio: await response.json<Portfolio>() }
}

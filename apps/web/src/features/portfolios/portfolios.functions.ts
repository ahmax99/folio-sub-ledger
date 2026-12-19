import { createServerFn } from '@tanstack/react-start'

import { OrganizationModel, PortfolioModel } from '@shared/config'

import { callApi } from '@/features/error/lib/handleApiError'

import * as portfoliosApi from './server/portfolios.server'

export const fetchPortfolios = createServerFn()
  .validator(OrganizationModel.orgIdParams)
  .handler(async ({ data: { orgId } }) =>
    callApi(portfoliosApi.listPortfolios(orgId))
  )

export const createPortfolio = createServerFn({ method: 'POST' })
  .validator(
    PortfolioModel.portfolioBody.extend(OrganizationModel.orgIdParams.shape)
  )
  .handler(async ({ data: { orgId, name } }) =>
    callApi(portfoliosApi.createPortfolio(orgId, { name }))
  )

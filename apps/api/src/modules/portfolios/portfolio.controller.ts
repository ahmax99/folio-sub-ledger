import { fromTypes, openapi } from '@elysiajs/openapi'
import { PortfolioModel } from '@shared/config'
import { Elysia } from 'elysia'

import { errorHandler } from '@/error/lib/errorHandler.js'
import { handleApiError } from '@/error/utils/handleApiError.js'
import { organizationPlugin } from '@/modules/organizations/organization.plugin.js'
import { portfolioPlugin } from '@/modules/portfolios/portfolio.plugin.js'

export const portfolioController = new Elysia({ prefix: '/portfolios' })
  .use(organizationPlugin)
  .use(portfolioPlugin)
  .use(errorHandler)
  .use(openapi({ references: fromTypes() }))
  .post(
    '/',
    async ({ body, org, portfolioService, set }) => {
      const created = await handleApiError(portfolioService.create(body, org))
      set.status = 201
      set.headers['cache-control'] = 'private, no-store'

      return created
    },
    {
      body: PortfolioModel.portfolioBody,
      organization: true,
      response: { 201: PortfolioModel.portfolio },
      detail: {
        summary: 'Create a client portfolio in the caller firm',
        description:
          'Owner or Analyst. A portfolio is one client reporting entity. Names are unique per firm, case-insensitively; a taken name returns 409.',
        tags: ['Portfolios']
      }
    }
  )
  .get(
    '/',
    async ({ org, portfolioService, set }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(portfolioService.list(org))
    },
    {
      organization: true,
      response: { 200: PortfolioModel.portfolioList },
      detail: {
        summary: "List the caller firm's portfolios",
        description: 'Owner or Analyst. Sorted by name, case-insensitively.',
        tags: ['Portfolios']
      }
    }
  )
  .get(
    '/:id',
    async ({ params, org, portfolioService, set }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(portfolioService.get(params.id, org))
    },
    {
      params: PortfolioModel.portfolioIdParams,
      organization: true,
      response: { 200: PortfolioModel.portfolio },
      detail: {
        summary: 'Read one portfolio',
        description:
          "Owner or Analyst. Another firm's portfolio returns 404, the same as an unknown id.",
        tags: ['Portfolios']
      }
    }
  )
  .patch(
    '/:id',
    async ({ params, body, org, portfolioService, set }) => {
      set.headers['cache-control'] = 'private, no-store'

      return handleApiError(portfolioService.rename(params.id, body, org))
    },
    {
      params: PortfolioModel.portfolioIdParams,
      body: PortfolioModel.portfolioBody,
      organization: true,
      response: { 200: PortfolioModel.portfolio },
      detail: {
        summary: 'Rename a portfolio',
        description:
          "Owner or Analyst. Only the name changes; every record keeps referencing the id. Another firm's portfolio returns 404.",
        tags: ['Portfolios']
      }
    }
  )
